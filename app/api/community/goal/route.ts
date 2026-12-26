import { NextResponse } from "next/server";
import { CONTENT_MONTHS, GOAL_MAX } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, stateOf } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Личная цель месяца. Пустой текст убирает цель
export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { month?: unknown; text?: unknown } | null;
  const month = CONTENT_MONTHS.find((m) => m.id === b?.month)?.id;
  if (!month || typeof b?.text !== "string") return fail("fields", 400);
  const { data: row, error } = await findMember(user.id);
  if (error) return dbFail("goal", error);
  if (!row) return fail("profile", 409);
  const goals = { ...row.goals }, text = b.text.trim().slice(0, GOAL_MAX);
  if (text) goals[month] = text; else delete goals[month];
  const saved = await getServiceClient().from("members").update({ goals }).eq("user_id", user.id);
  return saved.error ? dbFail("goal", saved.error) : NextResponse.json(stateOf(user, { ...row, goals }));
}
