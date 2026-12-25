import { NextResponse } from "next/server";
import { requireMember } from "@/lib/community-server";

export const dynamic = "force-dynamic";

// Открыта ли этому человеку новая версия
export async function GET(req: Request) {
  const user = await requireMember(req);
  return user instanceof NextResponse ? user : NextResponse.json({ ok: true });
}
