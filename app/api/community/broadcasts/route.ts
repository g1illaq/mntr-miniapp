import { NextResponse } from "next/server";
import { allRows } from "@/lib/all-rows";
import { audiences, fits, sendBatch, sendLetter, sendNewPhoto, type Letter } from "@/lib/broadcast";
import type { Broadcast, BroadcastState } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Row = Letter & { id: string; audience: string; created_at: string };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

async function state(wait = 0): Promise<BroadcastState> {
  const db = getServiceClient();
  const [rows, counts, groups] = await Promise.all([
    allRows<Row>((a, b) => db.from("broadcasts").select("*").order("created_at", { ascending: false }).order("id").range(a, b)),
    allRows<{ broadcast_id: string; status: string; n: number }>((a, b) => db.from("broadcast_counts").select("*").order("broadcast_id").order("status").range(a, b)),
    audiences(),
  ]);
  const n = (id: string, ...status: string[]) => counts.filter((c) => c.broadcast_id === id && status.includes(c.status)).reduce((sum, c) => sum + c.n, 0);
  return {
    wait, sizes: Object.fromEntries([...groups].map(([k, v]) => [k, v.size])),
    list: rows.map((r): Broadcast => ({ id: r.id, text: r.text, photo: r.photo, button: r.button, audience: r.audience, at: r.created_at, sent: n(r.id, "sent"), failed: n(r.id, "failed", "sending"), left: n(r.id, "pending") })),
  };
}

export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json(await state()); } catch (e) { return dbFail("broadcasts", e as { message: string }); }
}

export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return fail("key", 409);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getServiceClient(), id = typeof b.id === "string" && UUID.test(b.id) ? b.id : "";
  try {
    if (b.action === "send") {
      const { data, error } = await db.from("broadcasts").select("*").eq("id", id || "00000000-0000-0000-0000-000000000000").maybeSingle<Row>();
      if (error) throw error;
      return data ? NextResponse.json(await state(await sendBatch(token, id, data))) : fail("id", 404);
    }
    const image = typeof b.image === "string" ? b.image.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/)?.[1] : undefined;
    const letter: Letter = { text: typeof b.text === "string" ? b.text.trim() : "", photo: typeof b.photo === "string" && /^[\w-]{10,250}$/.test(b.photo) ? b.photo : null, button: b.button === "open" || b.button === "free" ? b.button : "" };
    if (!fits({ text: letter.text, photo: image || letter.photo })) return fail("text", 400);
    // Проверка: то же сообщение приходит только самому админу
    if (b.action === "test") {
      const r = image ? await sendNewPhoto(token, user.id, letter, Buffer.from(image, "base64")) : await sendLetter(token, user.id, letter);
      if (!r.ok) return fail(r.error_code === 403 || r.error_code === 400 ? "start" : "telegram", 409);
      return NextResponse.json({ photo: image ? r.result?.photo?.at(-1)?.file_id ?? null : letter.photo });
    }
    if (b.action !== "start" || !id || image) return fail("action", 400);
    const old = await db.from("broadcasts").select("id").eq("id", id).maybeSingle();
    if (old.error) throw old.error;
    const people = [...((await audiences()).get(String(b.audience)) || [])];
    if (!old.data) {
      // Отправляем ровно тому числу людей, которое показали перед подтверждением
      if (!people.length || people.length !== b.count) return fail("changed", 409);
      const { error } = await db.from("broadcasts").upsert({ id, ...letter, audience: String(b.audience) }, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw error;
    }
    for (let i = 0; i < people.length; i += 500) {
      const { error } = await db.from("broadcast_people").upsert(people.slice(i, i + 500).map((user_id) => ({ broadcast_id: id, user_id })), { onConflict: "broadcast_id,user_id", ignoreDuplicates: true });
      if (error) throw error;
    }
    return NextResponse.json(await state());
  } catch (e) { return dbFail("broadcasts", e as { message: string }); }
}
