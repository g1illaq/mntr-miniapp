import { NextResponse } from "next/server";
import { ANSWER, CONTENT_MONTHS, GOAL_PRACTICE, monthEnd, moscowToday, opensOn } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, stateOf, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { month?: string; week?: number; done?: boolean; text?: unknown } | null;
  const month = CONTENT_MONTHS.find((m) => m.id === body?.month);
  const week = body?.week;
  if (!month || !Number.isInteger(week) || week! < 0 || week! >= month.practices.length) return fail("fields", 400);
  if (body!.done && opensOn(month.id, week!) > moscowToday()) return fail("early", 400);
  if (monthEnd(month.id) < moscowToday()) return fail("over", 409); // месяц закрыт: его места уже не меняются
  const own = month.practices[week!] === GOAL_PRACTICE; // её подтверждает сама цель, ответ не нужен
  const text = typeof body!.text === "string" ? body!.text.trim().slice(0, ANSWER.max) : "";
  if (body!.done && !own && text.length < ANSWER.min) return fail("answer", 400);

  const { data: row, error } = await findMember(user.id);
  if (error) return dbFail("practice", error);
  if (!row) return fail("profile", 409);

  if (body!.done && own && !row.goals?.[month.id]) return fail("answer", 400);
  const weeks = new Set(row.done[month.id] || []);
  if (body!.done) weeks.add(week!); else weeks.delete(week!);
  const plan = { measure: "", by: "", tasks: [], ...row.goal_plans?.[month.id] }, answers = { ...plan.answers };
  if (body!.done && !own) answers[week!] = { text, at: new Date().toISOString() }; else delete answers[week!];
  const saved = await getServiceClient()
    .from("members")
    .update({ done: { ...row.done, [month.id]: [...weeks].sort((a, b) => a - b) }, goal_plans: { ...row.goal_plans, [month.id]: { ...plan, answers } } })
    .eq("user_id", user.id)
    .select("*")
    .single<MemberRow>();
  return saved.error ? dbFail("practice", saved.error) : NextResponse.json(stateOf(user, saved.data));
}
