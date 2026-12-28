import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { isFromTribute, paymentOf } from "@/lib/tribute";

export const dynamic = "force-dynamic";

// Сюда Tribute присылает новые подписки, продления и отмены. На любой ответ, кроме 2xx, он повторит отправку
export async function POST(req: Request) {
  const key = process.env.TRIBUTE_API_KEY;
  if (!key) return NextResponse.json({ status: "not configured" }, { status: 503 });
  const raw = await req.text();
  if (!isFromTribute(raw, req.headers.get("trbt-signature"), key)) return NextResponse.json({ status: "bad signature" }, { status: 401 });
  let event: Record<string, unknown>;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ status: "bad json" }, { status: 400 }); }
  const row = paymentOf(event);
  if (!row) {
    console.log("tribute: пропущено событие", event?.name);
    return NextResponse.json({ status: "skipped" });
  }
  const { error } = await getServiceClient().from("payments").upsert(row, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) {
    console.error("tribute:", error.message);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
  return NextResponse.json({ status: "ok" });
}
