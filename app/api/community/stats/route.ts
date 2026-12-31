import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { ADMIN_IDS } from "@/lib/auth";
import { CAPS, currentMonth, levelFor, moscowToday, SPRINTS, type Part, type MemberDetails, type MemberStat, type StatsState } from "@/lib/community";
import { dbFail, fail, requireAdmin, type MemberRow } from "@/lib/community-server";
import { lessonShare } from "@/lib/gamification";
import { toPass } from "@/lib/lesson-parts";
import { loadCourses } from "@/lib/library";
import { lessonName } from "@/lib/lesson-parts";
import { monthBefore, pickSprint, ratingMonth, scoreMonths, scoreSprint, sprintClock, sumScores, type DayRow, type GoalRow, type ProgressRow, type ReadRow, type Score } from "@/lib/rating";
import { loadExtra } from "@/lib/rating-extra";
import { getServiceClient } from "@/lib/supabase";
import type { LessonState } from "@/lib/types";
import type { Range } from "@/lib/watch";

export const dynamic = "force-dynamic";
const DAY = 86400000, WEEKS = 8;
type Progress = ProgressRow & { started_at: string; updated_at: string; position_sec: number | null; watched: Range[] | null };
type Member = MemberRow & { created_at: string };
interface Question { user_id: number; call_date: string; text: string; created_at: string }

const group = <T extends { user_id: number }>(rows: T[]) => {
  const map = new Map<number, T[]>();
  for (const r of rows) { const l = map.get(r.user_id); if (l) l.push(r); else map.set(r.user_id, [r]); }
  return (id: number) => map.get(id) || [];
};
const partsOf = (s?: Score) => Object.fromEntries((Object.keys(CAPS) as Part[]).map((k) => [k, s?.[k] || 0])) as Record<Part, number>;
const latest = (dates: (string | null | undefined)[]) => dates.filter(Boolean).sort((a, b) => Date.parse(a!) - Date.parse(b!)).at(-1) || null;

// Аналитика для того, кто управляет сообществом. ?id= открывает одного участника целиком
export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient(), clock = sprintClock(), now = Date.now(), month = ratingMonth(now), goalMonth = currentMonth(moscowToday()).id; // до января цель ставят уже на январь
  try {
    const [items, members, progress, reads, goals, days, questions, extra] = await Promise.all([
      loadCourses(),
      allRows<Member>((a, b) => db.from("members").select("*").order("id").range(a, b)),
      allRows<Progress>((a, b) => db.from("lesson_progress").select("*").order("user_id").order("lesson_key").range(a, b)),
      allRows<ReadRow>((a, b) => db.from("completed_materials").select("user_id,post_id,completed_at").order("user_id").order("post_id").range(a, b)),
      allRows<GoalRow>((a, b) => db.from("sprint_goals").select("*").order("user_id").order("sprint").range(a, b)),
      allRows<DayRow & { created_at: string }>((a, b) => db.from("sprint_days").select("*").order("user_id").order("sprint").order("day").range(a, b)),
      allRows<Question>((a, b) => db.from("call_questions").select("*").order("id").range(a, b)),
      loadExtra(),
    ]);
    const byKey = new Map(items.flatMap((item) => item.lessons.map((lesson) => [lesson.key, { item, lesson }] as const)));
    const of = { progress: group(progress), reads: group(reads), goals: group(goals), days: group(days), questions: group(questions) };
    const share = (r: Progress) => {
      const l = byKey.get(r.lesson_key)?.lesson;
      return l ? Math.round(lessonShare(l, { status: r.status, watched: r.watched ?? undefined, positionSec: r.position_sec || 0 } as LessonState) * 100) : 0;
    };
    const place = (r: Progress) => {
      const x = byKey.get(r.lesson_key)!;
      return { title: x.lesson.title, item: x.item.title, position: lessonName(x.lesson), share: share(r), at: r.updated_at };
    };
    const known = (id: number) => of.progress(id).filter((r) => byKey.has(r.lesson_key));

    const stat = (row: Member): MemberStat => {
      const rows = known(row.user_id), scores = scoreMonths(items, rows, of.reads(row.user_id), extra(row)), all = sumScores(Object.values(scores));
      const open = rows.filter((r) => r.status !== "completed").sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
      return {
        id: row.id, name: row.profile.name, photo: row.photo || "", job: row.profile.job, username: row.username || "", team: ADMIN_IDS.includes(row.user_id),
        level: levelFor(row.done, row.expert), joined: row.created_at,
        last: latest([row.created_at, ...rows.map((r) => r.updated_at), ...of.reads(row.user_id).map((r) => r.completed_at), ...of.goals(row.user_id).map((g) => g.created_at), ...of.days(row.user_id).map((d) => d.created_at), ...of.questions(row.user_id).map((q) => q.created_at)]),
        lessons: all.lessons, notes: rows.filter((r) => r.note?.trim()).length, points: all.points, month: scores[month]?.points || 0, fresh: scores[month]?.fresh || 0,
        plus: (scores[month]?.points || 0) - (scores[monthBefore(month)]?.points || 0), parts: { month: partsOf(scores[month]), points: partsOf(all) },
        stopped: open ? place(open) : null, goal: row.goals?.[goalMonth] || "",
        tasks: ((t) => [t.filter((x) => x.done).length, t.length] as [number, number])(row.goal_plans?.[goalMonth]?.tasks || []),
      };
    };

    const id = new URL(req.url).searchParams.get("id");
    if (id) {
      const row = members.find((x) => x.id === Number(id));
      if (!row) return fail("member", 404);
      const rows = known(row.user_id).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
      const scores = scoreMonths(items, rows, of.reads(row.user_id), extra(row));
      const details: MemberDetails = {
        ...stat(row), profile: row.profile, goals: row.goals ?? {}, plans: row.goal_plans ?? {}, practices: row.done,
        months: Object.entries(scores).map(([m, s]) => ({ month: m, points: s.points })).sort((a, b) => a.month.localeCompare(b.month)),
        courses: items.flatMap((i) => {
          const mine = rows.filter((r) => byKey.get(r.lesson_key)!.item === i);
          return mine.length ? [{ title: i.title, done: mine.filter((r) => r.status === "completed").length, total: toPass(i.lessons).length }] : [];
        }),
        open: rows.filter((r) => r.status !== "completed").map(place),
        done: rows.filter((r) => r.status === "completed").map((r) => ({ ...place(r), at: r.completed_at || r.updated_at })),
        written: rows.filter((r) => r.note?.trim()).map((r) => ({ ...place(r), text: r.note!, at: r.note_at || r.updated_at })),
        questions: of.questions(row.user_id).map((q) => ({ date: q.call_date, text: q.text })),
        sprints: of.goals(row.user_id).flatMap((g) => {
          const s = SPRINTS.find((x) => x.id === g.sprint);
          if (!s) return [];
          const score = scoreSprint(s, g, of.days(row.user_id).filter((d) => d.sprint === s.id), clock);
          return [{ title: s.title, goal: g.goal, weeks: g.plan.split("\n"), outcome: g.outcome, points: score.points, days: score.days }];
        }),
      };
      return NextResponse.json(details);
    }

    const list = members.map(stat), ids = new Set(members.map((x) => x.user_id));
    const live = progress.filter((r) => ids.has(r.user_id) && byKey.has(r.lesson_key));
    const midnight = Date.parse(moscowToday()+"T00:00:00+03:00");
    const daysAgo = (at: string) => -Math.floor((Date.parse(at) - midnight) / DAY);
    const since = (n: number) => list.filter((x) => x.last && daysAgo(x.last) < n).length;
    const passed = [...live.filter((r) => r.status === "completed" && r.completed_at).map((r) => r.completed_at!), ...reads.filter((r) => ids.has(r.user_id)).map((r) => r.completed_at)];
    const stuck = new Map<string, number>();
    for (const r of live) if (r.status !== "completed") stuck.set(r.lesson_key, (stuck.get(r.lesson_key) || 0) + 1);
    const sprint = pickSprint(clock.day, true), joined = goals.filter((g) => g.sprint === sprint?.id && ids.has(g.user_id)), today = days.filter((d) => d.sprint === sprint?.id && d.day === clock.day);
    const completions: Record<string,number> = {};
    for (const row of live) if (row.status === "completed") completions[row.lesson_key] = (completions[row.lesson_key] || 0) + 1;
    const state: StatsState = {
      completions,
      windows: [7,30,90].map(days => {
        const bars = Array<number>(days).fill(0);
        let previous = 0;
        for (const at of passed) {
          const ago = daysAgo(at);
          if (ago >= 0 && ago < days) bars[days-1-ago]++;
          else if (ago >= days && ago < days*2) previous++;
        }
        return { days, bars, previous, active: since(days), passed: bars.reduce((a,b)=>a+b,0),
          joined: list.filter(x=>x.joined && daysAgo(x.joined) < days).length };
      }),
      members: list, active7: since(7), active30: since(30),
      lessons: passed.length, notes: live.filter((r) => r.note?.trim()).length, questions: questions.length, goals: list.filter((x) => x.goal).length,
      // Последний столбик это текущие семь дней
      weeks: Array.from({ length: WEEKS }, (_, i) => passed.filter((at) => Math.floor((now - Date.parse(at)) / (7 * DAY)) === WEEKS - 1 - i).length),
      courses: items.filter((i) => i.lessons.length).map((i) => {
        const rows = live.filter((r) => byKey.get(r.lesson_key)!.item === i);
        return { title: i.title, learners: new Set(rows.map((r) => r.user_id)).size, started: rows.length, done: rows.filter((r) => r.status === "completed").length };
      }).filter((c) => c.learners).sort((a, b) => b.learners - a.learners || b.done - a.done).slice(0, 6),
      stuck: [...stuck].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ title: byKey.get(k)!.lesson.title, item: byKey.get(k)!.item.title, people: n })),
      sprint: sprint && { title: sprint.title, start: sprint.start, running: sprint.start <= clock.day && clock.day <= sprint.end, people: joined.length, plans: today.filter((d) => d.in_time).length, reports: today.filter((d) => d.report != null).length },
    };
    return NextResponse.json(state);
  } catch (e) { return dbFail("stats", e as { message: string }); }
}
