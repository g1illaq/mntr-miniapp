import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { ADMIN_IDS } from "@/lib/auth";
import { cameByPromo, MANAGER, type BaseState } from "@/lib/community";
import { dbFail, requireAdmin } from "@/lib/community-server";
import { mainChatSize, whoInMainChat } from "@/lib/main-chat";
import { getServiceClient } from "@/lib/supabase";
import { isOurs, paidNow, type PaymentRow } from "@/lib/tribute";

export const dynamic = "force-dynamic";

// Верх сводки: кто был на подписке раньше и кто пришёл после анонса 7 дней
export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient();
  try {
    const [rows, members] = await Promise.all([
      allRows<PaymentRow>((a, b) => db.from("payments").select("*").neq("period", "onetime").order("at", { ascending: false }).order("event_id", { ascending: false }).range(a, b)),
      allRows<{ user_id: number; username: string | null }>((a, b) => db.from("members").select("user_id,username").order("id").range(a, b)),
    ]);
    const people = new Map<number, PaymentRow[]>(); // у каждого от новых к старым
    for (const r of rows) if (isOurs(r.subscription)) people.set(r.user_id, [...(people.get(r.user_id) || []), r]);
    const ask = members.filter((m) => !people.has(m.user_id) && !ADMIN_IDS.includes(m.user_id) && m.username !== MANAGER).map((m) => m.user_id);
    const [inChat, chat] = await Promise.all([whoInMainChat(ask), mainChatSize()]);
    const state: BaseState = { old: { paid: 0, unseen: ask.filter((id) => inChat[id]).length }, promo: { came: 0, trial: 0, paid: 0, left: 0 }, chat };
    for (const list of people.values()) {
      const live = paidNow(list);
      if (!cameByPromo(list)) { if (live) state.old.paid++; continue; }
      state.promo.came++;
      state.promo[!live ? "left" : list[0].type === "trial" ? "trial" : "paid"]++;
    }
    return NextResponse.json(state);
  } catch (e) { return dbFail("base", e as { message: string }); }
}
