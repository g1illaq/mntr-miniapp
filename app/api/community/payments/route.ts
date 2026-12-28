import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import type { PaymentsState } from "@/lib/community";
import { dbFail, requireAdmin } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";
import { isOurs, type PaymentRow } from "@/lib/tribute";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient();
  try {
    const [rows, members] = await Promise.all([
      allRows<PaymentRow>((a, b) => db.from("payments").select("*").order("at", { ascending: false }).order("event_id", { ascending: false }).range(a, b)),
      allRows<{ id: number; user_id: number; name: string | null }>((a, b) => db.from("members").select("id,user_id,name:profile->>name").order("id").range(a, b)),
    ]);
    const known = new Map(members.map((x) => [x.user_id, x]));
    const state: PaymentsState = {
      connected: !!process.env.TRIBUTE_API_KEY,
      list: rows.filter((r) => isOurs(r.subscription)).map((r) => ({
        id: r.event_id, kind: r.kind, user: r.user_id, member: known.get(r.user_id)?.id ?? null, name: known.get(r.user_id)?.name || "", username: r.username || "",
        subscription: r.subscription, period: r.period, type: r.type, amount: r.amount / 100, currency: r.currency, until: r.expires_at, at: r.at,
      })),
    };
    return NextResponse.json(state);
  } catch (e) { return dbFail("payments", e as { message: string }); }
}
