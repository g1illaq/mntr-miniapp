import { NextResponse } from "next/server";
import { EDITOR_IDS } from "@/lib/auth";
import { requireMember } from "@/lib/community-server";

export const dynamic = "force-dynamic";

// Открыта ли этому человеку новая версия
export async function GET(req: Request) {
  const user = await requireMember(req);
  return user instanceof NextResponse ? user : NextResponse.json({ ok: true, admin: EDITOR_IDS.includes(user.id) });
}
