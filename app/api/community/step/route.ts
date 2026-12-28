import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/auth";
import { dbFail, fail } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Первый раз открыл приложение или нажал «Оплатить». Нужна подпись Telegram, доступ не нужен: шаги делают и те, кто ещё не оплатил
export async function POST(req: Request) {
  const user = userFromRequest(req);
  if (!user?.verified) return fail("auth", 401);
  const b = (await req.json().catch(() => null)) as { step?: unknown } | null;
  if (b?.step !== "open" && b?.step !== "pay") return fail("step", 400);
  const { error } = await getServiceClient().from("app_steps").upsert({ user_id: user.id, step: b.step }, { onConflict: "user_id,step", ignoreDuplicates: true });
  return error ? dbFail("step", error) : NextResponse.json({ ok: true });
}
