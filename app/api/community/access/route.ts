import { NextResponse } from "next/server";
import { EDITOR_IDS } from "@/lib/auth";
import { requireMember } from "@/lib/community-server";
import { userFromRequest } from "@/lib/auth";
import { HIDDEN, OPEN_TO_ALL } from "@/lib/open";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Открыта ли этому человеку новая версия
export async function GET(req: Request) {
  const user = await requireMember(req);
  if (!(user instanceof NextResponse)) return NextResponse.json({ ok: true, admin: EDITOR_IDS.includes(user.id) });
  if (user.status !== 403 || (await user.clone().json()).error !== "member") return user;
  const offer = await seesOffer(userFromRequest(req)!.id);
  return NextResponse.json({ error: HIDDEN && !offer ? "closed" : "member", offer }, { status: 403 });
}

// Витрина с тарифами: до открытия её видят только люди из таблицы testers
async function seesOffer(id: number): Promise<boolean> {
  if (OPEN_TO_ALL && !HIDDEN) return true;
  const { data } = await getServiceClient().from("testers").select("user_id").eq("user_id", id).maybeSingle();
  return !!data;
}
