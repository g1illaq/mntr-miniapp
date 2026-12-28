import { NextResponse } from "next/server";
import { callBot, congrats } from "@/lib/bot";
import { OPEN_TO_ALL } from "@/lib/open";
import { getServiceClient } from "@/lib/supabase";
import { givesAccess, isFromTribute, paymentOf, type PaymentRow } from "@/lib/tribute";

export const dynamic = "force-dynamic";

// Поздравляет с доступом. До открытия пишем только людям из таблицы testers. Не дошло: оплата уже записана, доступ открыт и без сообщения
async function greet(row: PaymentRow) {
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token || row.kind !== "new" || !givesAccess(row)) return;
  try {
    if (!OPEN_TO_ALL) {
      const { data } = await getServiceClient().from("testers").select("user_id").eq("user_id", row.user_id).maybeSingle();
      if (!data) return;
    }
    if (!(await callBot(token, "sendMessage", congrats(row.user_id, row.expires_at, row.type === "trial"))).ok) console.error("tribute: поздравление не дошло"); // человек не запускал бота
  } catch { console.error("tribute: поздравление не отправлено"); }
}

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
    console.log("tribute: пропущено событие", event?.name, (event?.payload as Record<string, unknown> | undefined)?.subscription_name);
    return NextResponse.json({ status: "skipped" });
  }
  const { data, error } = await getServiceClient().from("payments").upsert(row, { onConflict: "event_id", ignoreDuplicates: true }).select("event_id");
  if (error) {
    console.error("tribute:", error.message);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
  if (data?.length) await greet(row); // повтор того же события строк не добавляет, второго поздравления не будет
  return NextResponse.json({ status: "ok" });
}
