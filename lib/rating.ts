import { noPoints, toPass } from "@/lib/lesson-parts";
import { isArticle, noteCounts, XP } from "@/lib/gamification";
import { PLAN_FROM_HOUR, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, SPRINT_XP, SPRINTS, STREAK_DAYS, type Mark, type Outcome, type PlanItem, type Sprint, type SprintDay } from "@/lib/community";
import type { LibraryItem } from "@/lib/types";

// Подсчет баллов на сервере. Баллы нигде не хранятся: каждый раз считаются из отметок, поэтому не расходятся с ними
export interface ProgressRow { user_id: number; lesson_key: string; status: string; completed_at: string | null; note: string | null; note_at: string | null }
export interface ReadRow { user_id: number; post_id: number; completed_at: string }
export interface Score { points: number; lessons: number; notes: number }

const HOUR = 3600000;
// Москва весь год живет по UTC+3
export const moscowMonth = (at: string | number) => new Date(new Date(at).getTime() + 3 * HOUR).toISOString().slice(0, 7);

// Баллы одного участника по месяцам
export function scoreMonths(items: LibraryItem[], rows: ProgressRow[], reads: ReadRow[]): Record<string, Score> {
  const out: Record<string, Score> = {};
  const add = (at: string, points: number, what?: "lessons" | "notes") => {
    const s = (out[moscowMonth(at)] ??= { points: 0, lessons: 0, notes: 0 });
    s.points += points;
    if (what) s[what]++;
  };
  const byKey = new Map(rows.map((r) => [r.lesson_key, r]));
  const readAt = new Map(reads.map((r) => [Number(r.post_id), r.completed_at]));
  const seen = new Set<string>();
  for (const item of items) {
    const done: string[] = [], free = noPoints(item.messageId), lessons = toPass(item.lessons);
    for (const l of lessons) {
      const r = byKey.get(l.key);
      if (r?.status !== "completed" || !r.completed_at) continue;
      add(r.completed_at, free ? 0 : XP.lesson, "lessons");
      done.push(r.completed_at);
      // Заметка приносит баллы, когда урок пройден
      if (!free && r.note_at && noteCounts(r.note, seen)) add(Date.parse(r.note_at) > Date.parse(r.completed_at) ? r.note_at : r.completed_at, XP.note, "notes");
    }
    if (item.lessons.length) {
      if (!free && lessons.length && done.length === lessons.length) add(done.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)!, XP.course);
    } else if (isArticle(item) && readAt.has(item.id)) add(readAt.get(item.id)!, XP.article, "lessons");
  }
  return out;
}

export const sumScores = (list: Score[]): Score =>
  list.reduce((a, b) => ({ points: a.points + b.points, lessons: a.lessons + b.lessons, notes: a.notes + b.notes }), { points: 0, lessons: 0, notes: 0 });

// Места: при равных баллах место общее. Команда в таблице видна, но место и подарок не занимает
export function rank<T extends { name: string; points: number; team: boolean }>(rows: T[]): (T & { place: number | null })[] {
  const sorted = [...rows].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ru"));
  const rivals = sorted.filter((r) => !r.team);
  return sorted.map((r) => ({ ...r, place: r.team || !r.points ? null : rivals.findIndex((x) => x.points === r.points) + 1 }));
}

/* ── Спринт ──────────────────────────────────────────────────────── */
export interface DayRow { user_id: number; sprint: string; day: string; plan: string; items: PlanItem[]; in_time: boolean; report: string | null; outcome: Outcome | null }
export interface GoalRow { user_id: number; sprint: string; goal: string; plan: string; outcome: Outcome | null; created_at: string }

const DAY = 24 * HOUR;
export const moscowDay = (at: string | number) => new Date(new Date(at).getTime() + 3 * HOUR).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const sprintLength = (s: Sprint) => Math.round((Date.parse(s.end) - Date.parse(s.start)) / DAY) + 1;
export function sprintClock(now = Date.now()) {
  return { day: moscowDay(now), hour: new Date(now + 3 * HOUR).getUTCHours() };
}
// Первый день участника: старт спринта, а если записался позже, то день, в котором ещё можно успеть с планом
export function firstDay(s: Sprint, g: GoalRow): string {
  const at = sprintClock(Date.parse(g.created_at)), day = at.hour >= PLAN_UNTIL_HOUR ? addDays(at.day, 1) : at.day;
  return day > s.start ? day : s.start;
}
export const planOpen = (hour: number) => hour >= PLAN_FROM_HOUR && hour < PLAN_UNTIL_HOUR;
export const reportOpen = (hour: number) => hour >= REPORT_FROM_HOUR && hour < REPORT_UNTIL_HOUR;
const mark = (filled: boolean, past: boolean, hour: number, from: number, until: number): Mark =>
  filled ? "ok" : past || hour >= until ? "miss" : hour >= from ? "open" : "wait";

// Идущий спринт, иначе ближайший будущий, иначе последний прошедший
export function pickSprint(day: string, team: boolean): Sprint | null {
  const list = SPRINTS.filter((s) => team || !s.team).sort((a, b) => a.start.localeCompare(b.start));
  return list.find((s) => s.start <= day && day <= s.end) || list.find((s) => s.start > day) || list.at(-1) || null;
}

/*
  Счёт спринта по дням. План и отчёт в своё окно приносят баллы, пропущенный блок не приносит ничего,
  каждые три полных дня подряд дают бонус.
*/
export function scoreSprint(s: Sprint, g: GoalRow, rows: DayRow[], clock: { day: string; hour: number }) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days: SprintDay[] = [];
  let total = 0, streak = 0, closed = 0;
  for (let day = firstDay(s, g); day <= s.end && day <= clock.day; day = addDays(day, 1)) {
    const r = byDay.get(day), past = day < clock.day;
    const plan = mark(!!r?.in_time, past, clock.hour, PLAN_FROM_HOUR, PLAN_UNTIL_HOUR);
    const report = mark(r?.report != null, past, clock.hour, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR);
    const planPoints = plan === "ok" ? SPRINT_XP.plan : 0;
    const reportPoints = report === "ok" ? SPRINT_XP.report + (r!.outcome ? SPRINT_XP[r!.outcome] : 0) : 0;
    const full = plan === "ok" && report === "ok";
    if (full) { streak++; closed++; } else if (plan === "miss" || report === "miss") streak = 0;
    const bonus = full && streak % STREAK_DAYS === 0;
    const points = planPoints + reportPoints + (bonus ? SPRINT_XP.streak : 0);
    total += points;
    days.push({ day, items: r?.items ?? [], comment: r?.report ?? "", plan, report, planPoints, reportPoints, points, bonus });
  }
  total += g.outcome === "done" ? SPRINT_XP.goal : g.outcome === "part" ? SPRINT_XP.goal / 2 : 0;
  return { points: total, streak, closed, days };
}
