import { NextResponse } from "next/server";
import { cardOf, dbFail, requireMember, seenBy, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const { data, error } = await getServiceClient().from("members").select("*").order("updated_at", { ascending: false }).returns<MemberRow[]>();
  if (error) return dbFail("members", error);
  const cards = seenBy(data || [], user.id).map((r) => cardOf(r, user.id));
  return NextResponse.json({ members: cards.sort((a, b) => Number(b.mine) - Number(a.mine)) });
}
