import { NextResponse } from "next/server";
import { CONTENT_MONTHS, GOAL_MAX, GOAL_TASKS, monthEnd, type GoalPlan } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, stateOf } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
function planOf(v: unknown, month: string): GoalPlan | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>, by = line(p.by, 10);
  const tasks = (Array.isArray(p.tasks) ? p.tasks : []).slice(0, GOAL_TASKS.max).flatMap((t) => {
    const text = line(t?.text, GOAL_TASKS.length), week = Number(t?.week);
    return text && [0, 1, 2, 3].includes(week) ? [{ text, week, done: t.done === true }] : [];
  });
  return { measure: line(p.measure, GOAL_MAX), by: /^\d{4}-\d\d-\d\d$/.test(by) && by >= `${month}-01` && by <= monthEnd(month) ? by : "", tasks };
}

// Личная цель месяца и её разбор на задачи. Пустой текст убирает и цель, и задачи
export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { month?: unknown; text?: unknown; plan?: unknown } | null;
  const month = CONTENT_MONTHS.find((m) => m.id === b?.month)?.id;
  if (!month || typeof b?.text !== "string") return fail("fields", 400);
  const { data: row, error } = await findMember(user.id);
  if (error) return dbFail("goal", error);
  if (!row) return fail("profile", 409);
  const goals = { ...row.goals }, goal_plans = { ...row.goal_plans }, text = line(b.text, GOAL_MAX), plan = planOf(b.plan, month);
  if (text) goals[month] = text; else { delete goals[month]; delete goal_plans[month]; }
  if (text && plan) goal_plans[month] = plan;
  const saved = await getServiceClient().from("members").update({ goals, goal_plans }).eq("user_id", user.id);
  return saved.error ? dbFail("goal", saved.error) : NextResponse.json(stateOf(user, { ...row, goals, goal_plans }));
}
