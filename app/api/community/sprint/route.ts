import { NextResponse } from "next/server";
import { ADMIN_IDS } from "@/lib/auth";
import { allRows } from "@/lib/all-rows";
import { OUTCOMES, SPRINT_TEXT, type Outcome, type SprintState } from "@/lib/community";
import { cardOf, dbFail, fail, findMember, requireMember, type MemberRow } from "@/lib/community-server";
import { addDays, dayPoints, goalPoints, pickSprint, rank, sprintClock, sprintLength, type DayRow, type GoalRow } from "@/lib/rating";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const JOIN_BEFORE = 7;   // за сколько дней до старта можно записаться
const FINISH_AFTER = 2;  // сколько дней после конца можно подвести итог

const windows = (s: { start: string; end: string }, day: string) => ({
  joinFrom: addDays(s.start, -JOIN_BEFORE),
  canJoin: day >= addDays(s.start, -JOIN_BEFORE) && day <= s.end,
  running: day >= s.start && day <= s.end,
  canFinish: day >= s.end && day <= addDays(s.end, FINISH_AFTER),
});

async function stateFor(userId: number): Promise<SprintState> {
  const clock = sprintClock(), sprint = pickSprint(clock.day, ADMIN_IDS.includes(userId));
  if (!sprint) return { sprint: null };
  const db = getServiceClient();
  const [goals, days] = await Promise.all([
    allRows<GoalRow>((a, b) => db.from("sprint_goals").select("*").eq("sprint", sprint.id).order("user_id").range(a, b)),
    allRows<DayRow>((a, b) => db.from("sprint_days").select("*").eq("sprint", sprint.id).order("user_id").order("day").range(a, b)),
  ]);
  const members = goals.length ? await allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)) : [];
  const rows = goals.flatMap((g) => {
    const member = members.find((x) => x.user_id === g.user_id);
    if (!member) return [];
    const { id, name, photo, mine } = cardOf(member, userId), own = days.filter((d) => d.user_id === g.user_id);
    // Чужие цели и отчеты не отдаем: участники видят только баллы и число закрытых дней
    return [{ id, name, photo, mine, team: ADMIN_IDS.includes(g.user_id), points: own.reduce((n, d) => n + dayPoints(d), goalPoints(g)), days: own.filter((d) => d.report).length }];
  });
  const goal = goals.find((g) => g.user_id === userId);
  return {
    sprint: { id: sprint.id, title: sprint.title, start: sprint.start, end: sprint.end, team: !!sprint.team, length: sprintLength(sprint) },
    ...clock, ...windows(sprint, clock.day),
    goal: goal ? { text: goal.goal, outcome: goal.outcome } : null,
    days: days.filter((d) => d.user_id === userId).map((d) => ({ day: d.day, plan: d.plan, inTime: d.in_time, report: d.report, outcome: d.outcome, points: dayPoints(d) })),
    list: rank(rows),
  };
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await stateFor(user.id)); } catch (e) { return dbFail("sprint", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { action?: string; sprint?: string; day?: string; text?: string; outcome?: string } | null;
  const { day, morning, evening } = sprintClock(), sprint = pickSprint(day, ADMIN_IDS.includes(user.id));
  // Экран мог остаться открытым с прошлого дня: запись не должна уехать в новый
  if (!b || !sprint || b.sprint !== sprint.id || b.day !== day) return fail("stale", 409);
  const text = typeof b.text === "string" ? b.text.trim().slice(0, SPRINT_TEXT.max) : "";
  const outcome = OUTCOMES.some((o) => o.key === b.outcome) ? (b.outcome as Outcome) : null;
  const long = text.length >= SPRINT_TEXT.min, w = windows(sprint, day), key = { user_id: user.id, sprint: sprint.id };
  const db = getServiceClient();

  try {
    const member = await findMember(user.id);
    if (member.error) throw member.error;
    if (!member.data) return fail("profile", 409);
    const { data: goal, error: goalError } = await db.from("sprint_goals").select("*").match(key).maybeSingle<GoalRow>();
    if (goalError) throw goalError;

    if (b.action === "join") {
      if (!long) return fail("short", 400);
      if (goal || !w.canJoin) return fail("closed", 409);
      const { error } = await db.from("sprint_goals").insert({ ...key, goal: text });
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }
    if (!goal) return fail("closed", 409);
    if (b.action === "finish") {
      if (!outcome) return fail("fields", 400);
      if (!w.canFinish) return fail("closed", 409);
      const { error } = await db.from("sprint_goals").update({ outcome }).match(key);
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }

    if (!w.running) return fail("closed", 409);
    const { data: today, error: dayError } = await db.from("sprint_days").select("*").match({ ...key, day }).maybeSingle<DayRow>();
    if (dayError) throw dayError;
    if (b.action === "plan") {
      if (!long) return fail("short", 400);
      // После утра цель уже не меняем, иначе ее можно подогнать под результат
      if (today && !morning) return fail("closed", 409);
      const { error } = today
        ? await db.from("sprint_days").update({ plan: text }).match({ ...key, day })
        : await db.from("sprint_days").insert({ ...key, day, plan: text, in_time: morning });
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }
    if (b.action === "report") {
      if (!long || !outcome) return fail(long ? "fields" : "short", 400);
      if (!today || !evening) return fail("closed", 409);
      const { error } = await db.from("sprint_days").update({ report: text, outcome }).match({ ...key, day });
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }
    return fail("action", 400);
  } catch (e) {
    return dbFail("sprint", e as { message: string });
  }
}
