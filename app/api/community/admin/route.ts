import { NextResponse } from "next/server";
import { isTopic } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import { MAX_BOT_BYTES, UPLOADED } from "@/lib/library";
import { getServiceClient } from "@/lib/supabase";
import { embedOf } from "@/lib/video";

export const dynamic = "force-dynamic";
const MAX_UPLOAD = 50 * 1024 * 1024; // предел бесплатного тарифа Supabase

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Что скрыто и каким видео из Telegram не хватает файла
export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient();
  const [hidden, big] = await Promise.all([
    db.from("posts").select("id, caption").eq("hidden", true),
    db.from("lessons").select("id", { count: "exact", head: true }).gt("file_size", MAX_BOT_BYTES).is("storage_path", null).is("video_url", null).not("hidden", "is", true),
  ]);
  const error = hidden.error || big.error;
  if (error) return dbFail("admin", error);
  return NextResponse.json({ hidden: (hidden.data || []).map((p) => ({ id: p.id, title: (p.caption || "").split("\n")[0].slice(0, 80) })), big: big.count || 0 });
}

export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getServiceClient();

  switch (b.action) {
    case "post.create": {
      const title = text(b.title, 110);
      if (!title || !isTopic(b.topic)) return fail("fields", 400);
      const { data, error } = await db.from("posts").insert({
        message_id: Date.now(), caption: title, body: text(b.text, 20000) || null, hashtags: [],
        topic: b.topic, next_only: true, published_at: new Date().toISOString(),
      }).select("id").single();
      return error ? dbFail("post.create", error) : NextResponse.json({ id: data.id });
    }
    case "post.update": {
      const patch: Record<string, unknown> = {};
      if (isTopic(b.topic)) patch.topic = b.topic;
      if (typeof b.hidden === "boolean") patch.hidden = b.hidden;
      if (!Object.keys(patch).length) return fail("fields", 400);
      const { error } = await db.from("posts").update(patch).eq("id", Number(b.id));
      return error ? dbFail("post.update", error) : NextResponse.json({ ok: true });
    }
    // Браузер загружает файл прямо в хранилище по одноразовой ссылке, минуя наш сервер
    case "lesson.upload": {
      const size = Number(b.size);
      if (!(size > 0)) return fail("fields", 400);
      if (size > MAX_UPLOAD) return fail("size", 413);
      const ext = text(b.name, 200).match(/\.([a-z0-9]{1,5})$/i)?.[1].toLowerCase() || "bin";
      const { data, error } = await db.storage.from("lessons").createSignedUploadUrl(`${crypto.randomUUID()}.${ext}`);
      return error ? dbFail("lesson.upload", error) : NextResponse.json({ path: data.path, url: data.signedUrl });
    }
    case "lesson.save": {
      const url = text(b.url, 1500), embed = url ? embedOf(url) : null, path = text(b.path, 80);
      if (url && !embed) return fail("link", 400);
      if (!embed && !/^[\w-]+\.\w+$/.test(path)) return fail("fields", 400);
      const type = text(b.type, 80), title = text(b.title, 120);
      const source = {
        kind: embed || type.startsWith("video/") ? "video" : "document",
        video_url: embed, storage_path: embed ? null : path, mime_type: embed ? null : type || null, file_name: embed ? null : text(b.name, 200) || null,
        ...(Number(b.duration) > 0 ? { duration: Math.round(Number(b.duration)) } : {}),
      };
      if (Number(b.id)) {
        const { data: old } = await db.from("lessons").select("storage_path").eq("id", Number(b.id)).maybeSingle();
        const { error } = await db.from("lessons").update({ ...source, ...(title ? { title } : {}) }).eq("id", Number(b.id));
        if (error) return dbFail("lesson.save", error);
        if (old?.storage_path && old.storage_path !== source.storage_path) await db.storage.from("lessons").remove([old.storage_path]);
        return NextResponse.json({ ok: true });
      }
      if (!Number(b.post) || !(Number(b.position) > 0)) return fail("fields", 400);
      const { error } = await db.from("lessons").insert({
        ...source, title: title || null, post_message_id: Number(b.post), position: Math.floor(Number(b.position)),
        source_chat_id: UPLOADED, source_msg_id: Date.now(), file_size: Number(b.size) || null,
      });
      return error ? dbFail("lesson.save", error) : NextResponse.json({ ok: true });
    }
    case "lesson.update": {
      const patch: Record<string, unknown> = {};
      if (text(b.title, 120)) patch.title = text(b.title, 120);
      if (b.hidden === true) patch.hidden = true;
      if (Number(b.post)) Object.assign(patch, { post_message_id: Number(b.post), position: null });
      if (!Object.keys(patch).length) return fail("fields", 400);
      const { error } = await db.from("lessons").update(patch).eq("id", Number(b.id));
      return error ? dbFail("lesson.update", error) : NextResponse.json({ ok: true });
    }
  }
  return fail("action", 400);
}
