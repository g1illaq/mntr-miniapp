import { NextResponse } from "next/server";
import { CONTENT_MONTHS, moscowToday, opensOn } from "@/lib/community";
import { dbFail, fail, findMember, requireMember, stateOf, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { month?: string; week?: number; done?: boolean } | null;
  const month = CONTENT_MONTHS.find((m) => m.id === body?.month);
  const week = body?.week;
  if (!month || !Number.isInteger(week) || week! < 0 || week! >= month.practices.length) return fail("fields", 400);
  if (body!.done && opensOn(month.id, week!) > moscowToday()) return fail("early", 400);

  const { data: row, error } = await findMember(user.id);
  if (error) return dbFail("practice", error);
  if (!row) return fail("profile", 409);

  const weeks = new Set(row.done[month.id] || []);
  if (body!.done) weeks.add(week!); else weeks.delete(week!);
  const saved = await getServiceClient()
    .from("members")
    .update({ done: { ...row.done, [month.id]: [...weeks].sort((a, b) => a - b) } })
    .eq("user_id", user.id)
    .select("*")
    .single<MemberRow>();
  return saved.error ? dbFail("practice", saved.error) : NextResponse.json(stateOf(user, saved.data));
}
