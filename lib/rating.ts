import { isArticle, noteCounts, XP } from "@/lib/gamification";
import { PLAN_UNTIL_HOUR, REPORT_UNTIL_HOUR, SPRINT_XP, SPRINTS, STREAK_DAYS, type Outcome, type Sprint, type SprintDay } from "@/lib/community";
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
    const done: string[] = [];
    for (const l of item.lessons) {
      const r = byKey.get(l.key);
      if (r?.status !== "completed" || !r.completed_at) continue;
      add(r.completed_at, XP.lesson, "lessons");
      done.push(r.completed_at);
      // Заметка приносит баллы, когда урок пройден
      if (r.note_at && noteCounts(r.note, seen)) add(Date.parse(r.note_at) > Date.parse(r.completed_at) ? r.note_at : r.completed_at, XP.note, "notes");
    }
    if (item.lessons.length) {
      if (done.length === item.lessons.length) add(done.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)!, XP.course);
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
export interface DayRow { user_id: number; sprint: string; day: string; plan: string; in_time: boolean; report: string | null; outcome: Outcome | null }
export interface GoalRow { user_id: number; sprint: string; goal: string; plan: string; outcome: Outcome | null; created_at: string }

const DAY = 24 * HOUR;
export const moscowDay = (at: string | number) => new Date(new Date(at).getTime() + 3 * HOUR).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const sprintLength = (s: Sprint) => Math.round((Date.parse(s.end) - Date.parse(s.start)) / DAY) + 1;
export function sprintClock(now = Date.now()) {
  return { day: moscowDay(now), hour: new Date(now + 3 * HOUR).getUTCHours() };
}
// Первый день участника: старт спринта или день записи, если записался позже
export const firstDay = (s: Sprint, g: GoalRow) => { const joined = moscowDay(g.created_at); return joined > s.start ? joined : s.start; };
export const planInTime = (first: boolean, hour: number) => hour < (first ? REPORT_UNTIL_HOUR : PLAN_UNTIL_HOUR);

// Идущий спринт, иначе ближайший будущий, иначе последний прошедший
export function pickSprint(day: string, team: boolean): Sprint | null {
  const list = SPRINTS.filter((s) => team || !s.team).sort((a, b) => a.start.localeCompare(b.start));
  return list.find((s) => s.start <= day && day <= s.end) || list.find((s) => s.start > day) || list.at(-1) || null;
}

/*
  Счёт спринта по дням. План и отчёт приносят баллы, пропуск отнимает, каждые три дня подряд вовремя дают бонус.
  Ниже нуля счёт не опускается: после плохой недели можно вернуться и не отыгрывать долг.
*/
export function scoreSprint(s: Sprint, g: GoalRow, rows: DayRow[], clock: { day: string; hour: number }) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days: SprintDay[] = [];
  let total = 0, streak = 0, closed = 0;
  const first = firstDay(s, g);
  for (let day = first; day <= s.end && day <= clock.day; day = addDays(day, 1)) {
    const r = byDay.get(day), today = day === clock.day, over = !today || clock.hour >= REPORT_UNTIL_HOUR;
    const noPlan = !r && (over || !planInTime(day === first, clock.hour)), noReport = !r?.report && over;
    let points = (r?.in_time ? SPRINT_XP.plan : 0) + (r?.report ? SPRINT_XP.report + (r.outcome ? SPRINT_XP[r.outcome] : 0) : 0)
      + (noPlan ? SPRINT_XP.miss : 0) + (noReport ? SPRINT_XP.miss : 0);
    const full = !!r?.in_time && !!r.report;
    if (full) streak++;
    else if (over || (r && !r.in_time) || noPlan) streak = 0; // сегодняшний незаконченный день серию не рвёт
    const bonus = full && streak % STREAK_DAYS === 0;
    if (bonus) points += SPRINT_XP.streak;
    if (r?.report) closed++;
    total = Math.max(0, total + points);
    days.push({ day, plan: r?.plan ?? null, inTime: !!r?.in_time, report: r?.report ?? null, outcome: r?.outcome ?? null, points, bonus,
      state: r?.report ? "full" : noPlan || noReport ? "miss" : r ? "half" : "open" });
  }
  total += g.outcome === "done" ? SPRINT_XP.goal : g.outcome === "part" ? SPRINT_XP.goal / 2 : 0;
  return { points: total, streak, closed, days };
}
