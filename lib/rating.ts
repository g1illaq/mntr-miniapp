import { noteCounts, XP } from "@/lib/gamification";
import { REPORT_FROM_HOUR, PLAN_UNTIL_HOUR, SPRINT_XP, SPRINTS, type Outcome, type Sprint } from "@/lib/community";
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
      if (r?.status === "completed" && r.completed_at) { add(r.completed_at, XP.lesson, "lessons"); done.push(r.completed_at); }
      if (r?.note_at && noteCounts(r.note, seen)) add(r.note_at, XP.note, "notes");
    }
    if (item.lessons.length) {
      if (done.length === item.lessons.length) add(done.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)!, XP.course);
    } else if (readAt.has(item.id)) add(readAt.get(item.id)!, XP.article, "lessons");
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
export interface GoalRow { user_id: number; sprint: string; goal: string; outcome: Outcome | null }

// День спринта меняется в 3 часа ночи по Москве, чтобы поздний отчет попал в свой день. Это ровно полночь UTC
export function sprintClock(now = new Date()) {
  const hour = (now.getUTCHours() + 3) % 24, late = hour < 3;
  return { day: now.toISOString().slice(0, 10), morning: !late && hour < PLAN_UNTIL_HOUR, evening: late || hour >= REPORT_FROM_HOUR };
}
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 24 * HOUR).toISOString().slice(0, 10);
export const sprintLength = (s: Sprint) => Math.round((Date.parse(s.end) - Date.parse(s.start)) / (24 * HOUR)) + 1;

// Идущий спринт, иначе ближайший будущий, иначе последний прошедший
export function pickSprint(day: string, team: boolean): Sprint | null {
  const list = SPRINTS.filter((s) => team || !s.team).sort((a, b) => a.start.localeCompare(b.start));
  return list.find((s) => s.start <= day && day <= s.end) || list.find((s) => s.start > day) || list.at(-1) || null;
}
export const dayPoints = (d: DayRow) =>
  (d.in_time ? SPRINT_XP.plan : 0) + (d.report ? SPRINT_XP.report + (d.outcome ? SPRINT_XP[d.outcome] : 0) : 0);
export const goalPoints = (g: GoalRow) => (g.outcome === "done" ? SPRINT_XP.goal : g.outcome === "part" ? SPRINT_XP.goal / 2 : 0);
