import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { moscowToday, type BotVisit, type FunnelState } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import type { GrantRow } from "@/lib/grants";
import { getServiceClient } from "@/lib/supabase";
import { isOurs, paidNow, type PaymentRow } from "@/lib/tribute";
import type { VisitRow } from "@/lib/visits";

export const dynamic = "force-dynamic";

async function state(): Promise<FunnelState> {
  const db = getServiceClient();
  const [visits, steps, payments, grants, links] = await Promise.all([
    allRows<VisitRow>((a, b) => db.from("bot_visits").select("*").order("first_at", { ascending: false }).order("user_id").order("source").range(a, b)),
    allRows<{ user_id: number; step: "open" | "pay" }>((a, b) => db.from("app_steps").select("user_id,step").order("user_id").order("step").range(a, b)),
    allRows<PaymentRow>((a, b) => db.from("payments").select("*").neq("period", "onetime").order("at", { ascending: false }).order("event_id", { ascending: false }).range(a, b)),
    allRows<Pick<GrantRow, "user_id" | "username">>((a, b) => db.from("access_grants").select("user_id,username").gte("until", moscowToday()).order("id").range(a, b)),
    allRows<{ source: string; title: string }>((a, b) => db.from("bot_links").select("source,title").order("created_at").order("source").range(a, b)),
  ]);
  const paid = new Map<number, PaymentRow[]>(), came = new Map<number, VisitRow[]>(); // у каждого человека от новых к старым
  for (const p of payments) if (isOurs(p.subscription)) paid.set(p.user_id, [...(paid.get(p.user_id) || []), p]);
  for (const v of visits) came.set(v.user_id, [...(came.get(v.user_id) || []), v]);
  const did = new Set(steps.map((s) => s.step + s.user_id));
  const ids = new Set(grants.map((g) => g.user_id)), names = new Set(grants.filter((g) => g.user_id === null).map((g) => g.username));
  const accessOf = (v: VisitRow): BotVisit["access"] => {
    const mine = paid.get(v.user_id) || [];
    if (paidNow(mine)) return mine[0].type === "trial" ? "trial" : "paid";
    return ids.has(v.user_id) || (!!v.username && names.has(v.username.toLowerCase())) ? "grant" : "";
  };
  return {
    links,
    visits: visits.map((v) => ({
      user: v.user_id, source: v.source, username: v.username || "", name: v.name, at: v.first_at,
      opened: did.has("open" + v.user_id), pay: did.has("pay" + v.user_id), access: accessOf(v),
    })),
    // Продажу записываем на последнюю ссылку, по которой человек пришёл до оплаты
    sales: payments.flatMap((p) => {
      const from = p.kind === "cancelled" || !isOurs(p.subscription) ? undefined : came.get(p.user_id)?.find((v) => v.first_at <= p.at);
      return from ? [{ user: p.user_id, source: from.source, amount: p.amount / 100, at: p.at }] : [];
    }),
  };
}

// Воронка: кто нажал «Старт», по какой ссылке, дошёл ли до оплаты
export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await state()); } catch (e) { return dbFail("visits", e as { message: string }); }
}

// Название ссылки. Удаление убирает только название: люди и продажи остаются под самой меткой
export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const source = typeof b.source === "string" ? b.source : "", title = typeof b.title === "string" ? b.title.trim().slice(0, 80) : "";
  if (!/^[a-z0-9_-]{1,64}$/.test(source) || source === "panel") return fail("source", 400);
  try {
    const db = getServiceClient().from("bot_links");
    if (b.action !== "delete" && !title) return fail("title", 400);
    const { error } = b.action === "delete" ? await db.delete().eq("source", source) : await db.upsert({ source, title }, { onConflict: "source" });
    if (error) throw error;
    return NextResponse.json(await state());
  } catch (e) { return dbFail("visits", e as { message: string }); }
}
