import { noPoints, toPass } from "@/lib/lesson-parts";
import { isArticle, isFresh, noteCounts, XP } from "@/lib/gamification";
import { ANSWER, BASE_CAP, CAPS, CONTENT_MONTHS, DEED_XP, doneIn, FIRST_MONTH, FRESH_CAP, GOAL_PRACTICE, PEOPLE_XP, type GoalPlan, type Part } from "@/lib/community";
import { PLAN_FROM_HOUR, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, SPRINT_XP, SPRINTS, STREAK_DAYS, type Mark, type Outcome, type PlanItem, type Sprint, type SprintDay } from "@/lib/community";
import type { LibraryItem } from "@/lib/types";

// Подсчет баллов на сервере. Баллы нигде не хранятся: каждый раз считаются из отметок, поэтому не расходятся с ними
export interface ProgressRow { user_id: number; lesson_key: string; status: string; completed_at: string | null; note: string | null; note_at: string | null }
export interface ReadRow { user_id: number; post_id: number; completed_at: string }
export interface Score extends Record<Part, number> { points: number; lessons: number; notes: number; fresh: number } // fresh: сколько новинок пройдено
export const ZERO: Score = { points: 0, lessons: 0, notes: 0, fresh: 0, study: 0, deed: 0, people: 0, sprint: 0 };
// Всё, что приносит баллы помимо уроков
export interface Extra {
  member: { goals?: Record<string, string>; goal_plans?: Record<string, GoalPlan>; done: Record<string, number[]> } | null;
  questions: { call_date: string; created_at: string }[];
  tips: { created_at: string }[];
  sprints: GoalRow[]; days: DayRow[];
}

const HOUR = 3600000;
// Москва весь год живет по UTC+3
export const moscowMonth = (at: string | number) => new Date(new Date(at).getTime() + 3 * HOUR).toISOString().slice(0, 7);

// До первого месяца рейтинга показываем уже его: цель и практики января ставят в конце декабря
export const ratingMonth = (now = Date.now()) => { const m = moscowMonth(now); return m < FIRST_MONTH ? FIRST_MONTH : m; };
export function monthBefore(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/*
  Баллы одного участника по месяцам. У каждого направления свой потолок, внутри учёбы отдельно за новинки и за старое с заметками.
  until: считать только то, что сделано до этого дня включительно (нужно для «Лучшего старта»).
*/
export function scoreMonths(items: LibraryItem[], rows: ProgressRow[], reads: ReadRow[], extra: Extra, until = "9999"): Record<string, Score> {
  const out: Record<string, Score> = {}, base: Record<string, number> = {};
  const of = (month: string) => (out[month] ??= { ...ZERO });
  // Новинки идут в study, старое и заметки копятся отдельно: у них свой потолок
  const old = (day: string, points: number) => { base[day.slice(0, 7)] = (base[day.slice(0, 7)] || 0) + points; };
  const pass = (item: LibraryItem, lesson: LibraryItem["lessons"][number] | null, at: string, free = false) => {
    const day = moscowDay(at), s = of(day.slice(0, 7));
    if (day > until) return;
    s.lessons++;
    if (free) return;
    if (isFresh(item, lesson, at)) { s.fresh++; s.study += XP.fresh; } else old(day, XP.old);
  };
  const byKey = new Map(rows.map((r) => [r.lesson_key, r]));
  const readAt = new Map(reads.map((r) => [Number(r.post_id), r.completed_at]));
  const seen = new Set<string>();
  for (const item of items) {
    const free = noPoints(item.messageId);
    for (const l of toPass(item.lessons)) {
      const r = byKey.get(l.key);
      if (r?.status !== "completed" || !r.completed_at) continue;
      pass(item, l, r.completed_at, free);
      // Заметка приносит баллы, когда урок пройден
      if (free || !r.note_at || !noteCounts(r.note, seen)) continue;
      const day = moscowDay(Date.parse(r.note_at) > Date.parse(r.completed_at) ? r.note_at : r.completed_at);
      if (day <= until) { of(day.slice(0, 7)).notes++; old(day, XP.note); }
    }
    if (isArticle(item) && readAt.has(item.id)) pass(item, null, readAt.get(item.id)!);
  }
  for (const [month, s] of Object.entries(out)) s.study = Math.min(FRESH_CAP, s.study) + Math.min(BASE_CAP, base[month] || 0);

  // Дело: цель, практики недели с ответом и рассказ об итоге месяца
  const { goals = {}, goal_plans = {}, done = {} } = extra.member || {};
  for (const month of CONTENT_MONTHS) {
    const plan = goal_plans[month.id], goal = !!goals[month.id];
    const counts = (a?: { text: string; at: string }) => !!a && a.text.trim().length >= ANSWER.min && moscowDay(a.at) <= until;
    let points = goal ? DEED_XP.goal : 0;
    for (const week of doneIn(done, month)) if (month.practices[week] === GOAL_PRACTICE ? goal : counts(plan?.answers?.[week])) points += DEED_XP.practice;
    if (goal && counts(plan?.review)) points += DEED_XP.review;
    if (points) of(month.id).deed += points;
  }

  // Комьюнити: один вопрос к каждому созвону и одна находка в день
  const calls = new Map<string, string>();
  for (const q of extra.questions) { const at = moscowDay(q.created_at), was = calls.get(q.call_date); if (!was || at < was) calls.set(q.call_date, at); }
  for (const day of calls.values()) if (day <= until) of(day.slice(0, 7)).people += PEOPLE_XP.question;
  for (const day of new Set(extra.tips.map((t) => moscowDay(t.created_at)))) if (day <= until) of(day.slice(0, 7)).people += PEOPLE_XP.tip;

  // Спринт целиком относится к месяцу, в котором он начался
  const clock = sprintClock();
  for (const g of extra.sprints) {
    const s = SPRINTS.find((x) => x.id === g.sprint);
    if (s && s.start <= until) of(s.start.slice(0, 7)).sprint += scoreSprint(s, g, extra.days.filter((d) => d.sprint === s.id), clock).points;
  }

  for (const s of Object.values(out)) {
    s.points = 0;
    for (const k of Object.keys(CAPS) as Part[]) { s[k] = Math.min(CAPS[k], s[k]); s.points += s[k]; }
  }
  return out;
}

export const sumScores = (list: Score[]): Score =>
  list.reduce((a, b) => { const s = { ...a }; for (const k of Object.keys(ZERO) as (keyof Score)[]) s[k] += b[k]; return s; }, { ...ZERO });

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
    const reportPoints = report === "ok" ? SPRINT_XP.report : 0;
    const full = plan === "ok" && report === "ok";
    if (full) { streak++; closed++; } else if (plan === "miss" || report === "miss") streak = 0;
    const bonus = full && streak % STREAK_DAYS === 0;
    const points = planPoints + reportPoints + (bonus ? SPRINT_XP.streak : 0);
    total += points;
    days.push({ day, items: r?.items ?? [], comment: r?.report ?? "", plan, report, planPoints, reportPoints, points, bonus });
  }
  if (g.outcome) total += SPRINT_XP.finish;
  return { points: total, streak, closed, days };
}
