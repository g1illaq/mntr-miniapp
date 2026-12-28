import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { GRANT_MAX, moscowToday, parseWho, splitWho, type Grant } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import type { GrantRow } from "@/lib/grants";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function list(): Promise<Grant[]> {
  const db = getServiceClient();
  const [rows, members] = await Promise.all([
    allRows<GrantRow>((a, b) => db.from("access_grants").select("*").order("until").order("id").range(a, b)),
    allRows<{ user_id: number; name: string | null }>((a, b) => db.from("members").select("user_id,name:profile->>name").order("id").range(a, b)),
  ]);
  const names = new Map(members.map((x) => [x.user_id, x.name]));
  return rows.map((r) => ({ id: r.id, user: r.user_id, username: r.username || "", name: (r.user_id && names.get(r.user_id)) || "", until: r.until, note: r.note }));
}

export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await list()); } catch (e) { return dbFail("grants", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getServiceClient(), id = Number(b.id) || 0, today = moscowToday(), updated_at = new Date().toISOString();
  try {
    if (b.action === "delete") {
      const { error } = await db.from("access_grants").delete().eq("id", id);
      if (error) throw error;
      return NextResponse.json(await list());
    }
    if (b.action === "close") {
      // Запись остаётся: она закрывает вход, даже если человек состоит в закрытом канале
      const until = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
      const { error } = await db.from("access_grants").update({ until, updated_at }).eq("id", id);
      if (error) throw error;
      return NextResponse.json(await list());
    }
    const until = typeof b.until === "string" ? b.until : "", note = typeof b.note === "string" ? b.note.trim().slice(0, 200) : "";
    if (!/^20\d\d-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until))) return fail("until", 400);
    if (until < today) return fail("past", 400);
    if (id) {
      const { error } = await db.from("access_grants").update({ until, note, updated_at }).eq("id", id);
      if (error) throw error;
      return NextResponse.json(await list());
    }
    const people = splitWho(typeof b.who === "string" ? b.who.slice(0, 20000) : "").map(parseWho);
    if (!people.length || people.length > GRANT_MAX || people.includes(null)) return fail("who", 400);
    // Этому человеку уже выдавали: второй записи не будет, поменяется дата
    for (const key of ["user_id", "username"] as const) {
      const values = new Set(people.flatMap((p) => (p && key in p ? [(p as Record<string, string | number>)[key]] : [])));
      if (!values.size) continue;
      const { error } = await db.from("access_grants").upsert([...values].map((v) => ({ [key]: v, until, note, updated_at })), { onConflict: key });
      if (error) throw error;
    }
    return NextResponse.json(await list());
  } catch (e) { return dbFail("grants", e as { message: string }); }
}
