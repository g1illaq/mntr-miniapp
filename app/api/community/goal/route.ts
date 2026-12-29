import { NextResponse } from "next/server";
import { ANSWER, CONTENT_MONTHS, GOAL_MAX, GOAL_TASKS, monthEnd, moscowToday, OUTCOMES, reviewOpen, type GoalPlan, type Outcome } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, stateOf } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const NO_PLAN: GoalPlan = { measure: "", by: "", tasks: [] };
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

// Личная цель месяца и её разбор на задачи. Пустой текст убирает и цель, и задачи. review: рассказ об итоге месяца
export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { month?: unknown; text?: unknown; plan?: unknown; review?: { text?: unknown; outcome?: unknown } } | null;
  const month = CONTENT_MONTHS.find((m) => m.id === b?.month)?.id;
  if (!month || (typeof b?.text !== "string" && !b?.review)) return fail("fields", 400);
  if (monthEnd(month) < moscowToday()) return fail("over", 409); // месяц закрыт: его места уже не меняются
  const { data: row, error } = await findMember(user.id);
  if (error) return dbFail("goal", error);
  if (!row) return fail("profile", 409);
  if (b!.review) {
    const text = typeof b!.review.text === "string" ? b!.review.text.trim().slice(0, ANSWER.max) : "", outcome = OUTCOMES.find((o) => o.key === b!.review!.outcome)?.key as Outcome | undefined;
    if (!reviewOpen(month, moscowToday()) || !row.goals?.[month]) return fail("closed", 409);
    if (text.length < ANSWER.min || !outcome) return fail("answer", 400);
    const goal_plans = { ...row.goal_plans, [month]: { ...NO_PLAN, ...row.goal_plans?.[month], review: { text, outcome, at: new Date().toISOString() } } };
    const { error } = await getServiceClient().from("members").update({ goal_plans }).eq("user_id", user.id);
    return error ? dbFail("goal", error) : NextResponse.json(stateOf(user, { ...row, goal_plans }));
  }
  const goals = { ...row.goals }, goal_plans = { ...row.goal_plans }, text = line(b!.text, GOAL_MAX), plan = planOf(b!.plan, month);
  // Ответы к практикам лежат рядом с задачами цели и при её правке или удалении остаются
  const { answers, review } = goal_plans[month] || {};
  if (text) goals[month] = text; else { delete goals[month]; delete goal_plans[month]; if (answers) goal_plans[month] = { ...NO_PLAN, answers }; }
  if (text && plan) goal_plans[month] = { ...plan, ...(answers && { answers }), ...(review && { review }) };
  const saved = await getServiceClient().from("members").update({ goals, goal_plans }).eq("user_id", user.id);
  return saved.error ? dbFail("goal", saved.error) : NextResponse.json(stateOf(user, { ...row, goals, goal_plans }));
}
