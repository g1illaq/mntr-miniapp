import { NextResponse } from "next/server";
import { CALL, EVENT_TYPES } from "@/lib/community";
import { dbFail, fail, requireAdmin, requireMember } from "@/lib/community-server";
import { loadEvents } from "@/lib/events";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireMember(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await loadEvents()); } catch (e) { return dbFail("events", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const db = getServiceClient(), id = Number(b.id) || 0;
  try {
    if (b.action === "delete") {
      const { error } = await db.from("events").delete().eq("id", id);
      if (error) throw error;
      return NextResponse.json(await loadEvents());
    }
    const date = text(b.date, 10), type = EVENT_TYPES.find((t) => t === b.type), title = text(b.title, 90), url = text(b.url, 500);
    if (!/^20\d\d-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)) || !type || !title) return fail("fields", 400);
    if (url && !/^https:\/\/\S+$/.test(url)) return fail("url", 400);
    const row = { date, type, title, note: text(b.note, 200), time: /^\d\d:\d\d$/.test(text(b.time, 5)) ? text(b.time, 5) : "", url };
    const old = id ? (await loadEvents()).find((e) => e.id === id) : undefined;
    const { error } = id ? await db.from("events").update(row).eq("id", id) : await db.from("events").insert(row);
    if (error) throw error;
    // Созвон перенесли: вопросы переезжают вместе с ним
    if (old?.call && type === CALL && old.date !== date) {
      const moved = await db.from("call_questions").update({ call_date: date }).eq("call_date", old.date);
      if (moved.error) throw moved.error;
    }
    return NextResponse.json(await loadEvents());
  } catch (e) { return dbFail("events", e as { message: string }); }
}
