import { NextResponse } from "next/server";
import { ADMIN_IDS } from "@/lib/auth";
import { allRows } from "@/lib/all-rows";
import { JOIN_DAYS, OUTCOMES, PLAN_ITEMS, SPRINT_TEXT, SPRINT_WEEKS, type Outcome, type PlanItem, type Sprint, type SprintState } from "@/lib/community";
import { cardOf, dbFail, fail, findMember, requireMember, seenBy, type MemberRow } from "@/lib/community-server";
import { addDays, firstDay, pickSprint, planOpen, rank, reportOpen, scoreSprint, sprintClock, sprintLength, type DayRow, type GoalRow } from "@/lib/rating";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const JOIN_BEFORE = 7;   // за сколько дней до старта можно записаться
const FINISH_AFTER = 2;  // сколько дней после конца можно подвести итог

const windows = (s: Sprint, day: string) => ({
  joinFrom: addDays(s.start, -JOIN_BEFORE),
  canJoin: day >= addDays(s.start, -JOIN_BEFORE) && day <= (s.team ? s.end : addDays(s.start, JOIN_DAYS - 1)),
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
  const members = goals.length ? seenBy(await allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)), userId) : [];
  const rows = goals.flatMap((g) => {
    const member = members.find((x) => x.user_id === g.user_id);
    if (!member) return [];
    const { id, name, photo, mine } = cardOf(member, userId);
    const score = scoreSprint(sprint, g, days.filter((d) => d.user_id === g.user_id), clock);
    // Чужие цели и отчеты не отдаем: участники видят только баллы и число закрытых дней
    return [{ id, name, photo, mine, team: ADMIN_IDS.includes(g.user_id), points: score.points, days: score.closed }];
  });
  const goal = goals.find((g) => g.user_id === userId), first = goal ? firstDay(sprint, goal) : "";
  const mine = goal && scoreSprint(sprint, goal, days.filter((d) => d.user_id === userId), clock);
  return {
    sprint: { id: sprint.id, title: sprint.title, start: sprint.start, end: sprint.end, team: !!sprint.team, length: sprintLength(sprint) },
    day: clock.day, ...windows(sprint, clock.day), canEditGoal: !!goal && clock.day <= first,
    planOpen: planOpen(clock.hour), reportOpen: reportOpen(clock.hour),
    goal: goal ? { text: goal.goal, weeks: goal.plan.split("\n"), outcome: goal.outcome, from: first } : null,
    streak: mine?.streak || 0,
    days: mine?.days || [],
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
  const b = (await req.json().catch(() => null)) as { action?: string; sprint?: string; day?: string; text?: unknown; weeks?: unknown; items?: unknown; outcome?: string } | null;
  const { day, hour } = sprintClock(), sprint = pickSprint(day, ADMIN_IDS.includes(user.id));
  // Экран мог остаться открытым с прошлого дня: запись не должна уехать в новый
  if (!b || !sprint || b.sprint !== sprint.id || b.day !== day) return fail("stale", 409);
  const clean = (v: unknown, max: number = SPRINT_TEXT.max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const line = (v: unknown) => clean(v, PLAN_ITEMS.length).replace(/\s+/g, " ");
  const text = clean(b.text), sent: unknown[] = Array.isArray(b.items) ? b.items : [];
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
      const weeks: unknown[] = Array.isArray(b.weeks) ? b.weeks : [];
      const plan = Array.from({ length: SPRINT_WEEKS }, (_, i) => line(weeks[i])).join("\n");
      // Цель и план на 21 день можно поправить до конца первого дня
      if (goal ? day > firstDay(sprint, goal) : !w.canJoin) return fail("closed", 409);
      const { error } = goal
        ? await db.from("sprint_goals").update({ goal: text, plan }).match(key)
        : await db.from("sprint_goals").insert({ ...key, goal: text, plan });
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

    if (!w.running || day < firstDay(sprint, goal)) return fail("closed", 409);
    const { data: today, error: dayError } = await db.from("sprint_days").select("*").match({ ...key, day }).maybeSingle<DayRow>();
    if (dayError) throw dayError;
    const save = async (row: Partial<DayRow>) => {
      const { error } = await db.from("sprint_days").upsert({ ...key, day, plan: today?.plan ?? "", ...row }, { onConflict: "user_id,sprint,day" });
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    };
    if (b.action === "plan") {
      if (!planOpen(hour)) return fail("closed", 409);
      const items: PlanItem[] = sent.map(line).filter((t) => t.length >= PLAN_ITEMS.min).slice(0, PLAN_ITEMS.max).map((t) => ({ text: t, done: false, note: "" }));
      if (!items.length) return fail("items", 400);
      return await save({ plan: items.map((i) => i.text).join("\n"), items, in_time: true });
    }
    if (b.action === "report") {
      if (!reportOpen(hour)) return fail("closed", 409);
      // Пункты берём из утреннего плана: в отчёте их только отмечают и дописывают, что вышло
      const items = (today?.items ?? []).map((i, k) => {
        const x = sent[k] as { done?: unknown; note?: unknown } | undefined;
        return { text: i.text, done: x?.done === true, note: line(x?.note) };
      });
      const done = items.filter((i) => i.done).length;
      if (!done && !long) return fail("short", 400);
      return await save({ items, report: text, outcome: !items.length ? null : done === items.length ? "done" : done ? "part" : "none" });
    }
    return fail("action", 400);
  } catch (e) {
    return dbFail("sprint", e as { message: string });
  }
}
