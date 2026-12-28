import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { EDITOR_IDS } from "@/lib/auth";
import { TIP, type TipsState } from "@/lib/community";
import { cardOf, dbFail, fail, findMember, requireMember, seenBy, type MemberRow } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
interface Row { id: number; user_id: number; text: string; created_at: string }

// Читают все участники. Удалить можно свою запись, а кто управляет материалами, удаляет любую
async function stateFor(userId: number): Promise<TipsState> {
  const db = getServiceClient();
  const [rows, members] = await Promise.all([
    allRows<Row>((a, b) => db.from("chat_tips").select("*").order("id").range(a, b)),
    allRows<MemberRow>((a, b) => db.from("members").select("*").order("id").range(a, b)),
  ]);
  const cards = new Map(seenBy(members, userId).map((x) => [x.user_id, cardOf(x, userId)]));
  return rows.reverse().map((r) => {
    const card = cards.get(r.user_id), mine = r.user_id === userId;
    return { id: r.id, text: r.text, at: r.created_at, name: card?.name || "Участник", photo: card?.photo || "", mine, can: mine || EDITOR_IDS.includes(userId) };
  });
}

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await stateFor(user.id)); } catch (e) { return dbFail("tips", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { action?: string; text?: unknown; id?: unknown } | null;
  const db = getServiceClient();
  try {
    if (b?.action === "delete") {
      if (typeof b.id !== "number") return fail("fields", 400);
      const q = db.from("chat_tips").delete().eq("id", b.id);
      const { error } = await (EDITOR_IDS.includes(user.id) ? q : q.eq("user_id", user.id));
      if (error) throw error;
      return NextResponse.json(await stateFor(user.id));
    }
    const text = typeof b?.text === "string" ? b.text.trim().slice(0, TIP.max) : "";
    if (text.length < TIP.min) return fail("short", 400);
    const member = await findMember(user.id);
    if (member.error) throw member.error;
    if (!member.data) return fail("profile", 409);
    const { count, error: countError } = await db.from("chat_tips").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).gte("created_at", new Date(Date.now() - 86400000).toISOString());
    if (countError) throw countError;
    if ((count || 0) >= TIP.day) return fail("tips", 409);
    const { error } = await db.from("chat_tips").insert({ user_id: user.id, text });
    if (error) throw error;
    return NextResponse.json(await stateFor(user.id));
  } catch (e) { return dbFail("tips", e as { message: string }); }
}
