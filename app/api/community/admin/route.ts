import { NextResponse } from "next/server";
import { isTopic } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import { isPlayable, MAX_BOT_BYTES, UPLOADED } from "@/lib/library";
import { getServiceClient } from "@/lib/supabase";
import { canSplit, countParts, partName, partsRoot, SINGLE_BYTES, splitSize } from "@/lib/parts";
import { storedParts } from "@/lib/part-storage";
import { bigKey, finishBig, isS3, newKey, openBig, partUrl, putUrl, s3Ready, s3Remove, s3Size } from "@/lib/media-s3";
import { copyPart, leftToMove, relink } from "@/lib/media-move";
import { MAX_CLIPS, type StoredClip } from "@/lib/clips";
import { embedOf } from "@/lib/video";

export const dynamic = "force-dynamic";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Поля урока, которые пишут руками. Присланное пустым очищает поле, не присланное не трогаем
function details(b: Record<string, unknown>) {
  const patch: Record<string, unknown> = {};
  if (text(b.title, 120)) patch.title = text(b.title, 120);
  if (typeof b.description === "string") patch.description = text(b.description, 8000) || null;
  if (typeof b.release === "string") patch.release_on = /^20\d\d-\d\d-\d\d$/.test(b.release) ? b.release : null;
  if (b.duration !== undefined) patch.duration = Number(b.duration) > 0 ? Math.min(86400, Math.round(Number(b.duration))) : null;
  return patch;
}

// Второе и следующие видео урока: keep это номер уже сохранённого, остальные только что загружены. null: файл не дошёл
async function clipsOf(list: unknown[], id: number): Promise<StoredClip[] | null> {
  if (list.length > MAX_CLIPS) return null;
  const { data, error } = id ? await getServiceClient().from("lessons").select("clips").eq("id", id).maybeSingle() : { data: null, error: null };
  if (error) throw error;
  const old = (data?.clips || []) as StoredClip[];
  const clips = await Promise.all((list as Record<string, unknown>[]).map(async (c): Promise<StoredClip | null> => {
    if (Number.isInteger(c?.keep)) return old[c.keep as number] ?? null;
    const path = text(c?.path, 150), size = Number(c?.size), duration = Math.round(Number(c?.duration)), name = text(c?.name, 200);
    if (!isS3(path) || !name || !(duration > 0 && duration < 86400) || !text(c?.type, 80).startsWith("video/")) return null;
    return size > 0 && (await s3Size(path)) === size ? { path, name, size, duration } : null;
  }));
  return clips.every((c) => c !== null) ? clips : null;
}

// Что скрыто и каким видео из Telegram не хватает файла
export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const db = getServiceClient();
  const [hidden, big, lessons] = await Promise.all([
    db.from("posts").select("id, caption, title_own").eq("hidden", true),
    db.from("lessons").select("id", { count: "exact", head: true }).gt("file_size", MAX_BOT_BYTES).is("storage_path", null).is("video_url", null).not("hidden", "is", true),
    db.from("lessons").select("id, title, post_message_id, shown_in").eq("hidden", true).order("id", { ascending: false }),
  ]);
  const error = hidden.error || big.error || lessons.error;
  if (error) return dbFail("admin", error);
  const homes = [...new Set((lessons.data || []).map((l) => l.shown_in ?? l.post_message_id))];
  const { data: posts } = homes.length ? await db.from("posts").select("message_id, caption, title_own").in("message_id", homes) : { data: [] };
  const home = new Map((posts || []).map((p) => [p.message_id, p.title_own || (p.caption || "").split("\n")[0].slice(0, 80)]));
  return NextResponse.json({ lessons: (lessons.data || []).map((l) => ({ id: l.id, title: l.title || "Урок", item: home.get(l.shown_in ?? l.post_message_id) || "" })), hidden: (hidden.data || []).map((p) => ({ id: p.id, title: p.title_own || (p.caption || "").split("\n")[0].slice(0, 80) })), big: big.count || 0 });
}

export const maxDuration = 60; // копирование куска в 32 МБ между хранилищами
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
        message_id: Date.now(), caption: title, title_own: title, body_own: text(b.text, 20000), summary: text(b.summary, 400), hashtags: [],
        study_min: Number(b.minutes)>0 ? Math.min(60000,Math.round(Number(b.minutes))) : null, topic: b.topic, from_chat: b.chat === true, next_only: true, published_at: new Date().toISOString(),
      }).select("id").single();
      return error ? dbFail("post.create", error) : NextResponse.json({ id: data.id });
    }
    case "post.update": {
      const patch: Record<string, unknown> = {};
      if (isTopic(b.topic)) patch.topic = b.topic;
      if (typeof b.chat === "boolean") patch.from_chat = b.chat;
      if (typeof b.hidden === "boolean") patch.hidden = b.hidden;
      if (text(b.title, 110)) patch.title_own = text(b.title, 110);
      if (typeof b.summary === "string") patch.summary = text(b.summary, 400);
      if (typeof b.text === "string") patch.body_own = text(b.text, 20000);
      if (b.minutes !== undefined) patch.study_min = Number(b.minutes) > 0 ? Math.min(60000, Math.round(Number(b.minutes))) : null;
      if (!Object.keys(patch).length) return fail("fields", 400);
      const { error } = await db.from("posts").update(patch).eq("id", Number(b.id));
      return error ? dbFail("post.update", error) : NextResponse.json({ ok: true });
    }
    // Браузер загружает файл прямо в хранилище по одноразовой ссылке, минуя наш сервер
    case "lesson.parts": {
      const root = partsRoot(text(b.hash, 65), Number(b.size));
      if (!root) return fail("size", 413);
      const n = Number(b.index);
      if (b.index !== undefined && (!Number.isInteger(n) || n < 0 || n >= countParts(Number(b.size)))) return fail("fields", 400);
      if (s3Ready()) {
        const key = bigKey(text(b.hash, 65), Number(b.size), text(b.name, 200)), session = text(b.session, 1000);
        try {
          if (b.index === undefined) return NextResponse.json({ path: key, ...(await openBig(key, Number(b.size), text(b.type, 80) || "video/mp4", session)) });
          return session ? NextResponse.json({ url: await partUrl(key, session, n) }) : fail("fields", 400);
        } catch (e) { console.error("lesson.parts", e); return fail("storage", 503); }
      }
      if (b.index === undefined) {
        try { return NextResponse.json({ path: root, done: await storedParts(root) }); }
        catch { return fail("storage", 503); }
      }
      const { data, error } = await db.storage.from("lessons").createSignedUploadUrl(root + "/" + partName(n));
      return error ? dbFail("lesson.parts", error) : NextResponse.json({ url: data.signedUrl });
    }
    // Все части загружены: хранилище собирает их в один файл
    case "lesson.finish": {
      const path = text(b.path, 150);
      if (!isS3(path)) return fail("fields", 400);
      try { return (await finishBig(path, Number(b.size), text(b.session, 1000))) ? NextResponse.json({ ok: true }) : fail("incomplete", 409); }
      catch (e) { console.error("lesson.finish", e); return fail("storage", 503); }
    }
    case "lesson.upload": {
      const size = Number(b.size);
      if (!(size > 0)) return fail("fields", 400);
      if (size > SINGLE_BYTES) return fail("size", 413);
      if (s3Ready()) {
        const path = newKey(text(b.name, 200));
        return NextResponse.json({ path, url: await putUrl(path) });
      }
      const ext = text(b.name, 200).match(/\.([a-z0-9]{1,5})$/i)?.[1].toLowerCase() || "bin";
      const { data, error } = await db.storage.from("lessons").createSignedUploadUrl(`${crypto.randomUUID()}.${ext}`);
      return error ? dbFail("lesson.upload", error) : NextResponse.json({ path: data.path, url: data.signedUrl });
    }
    // Дошёл ли файл целиком: ответ хранилища мог потеряться по дороге
    case "lesson.arrived": {
      const path = text(b.path, 150);
      if (isS3(path)) {
        try { return NextResponse.json({ ok: (await s3Size(path)) === Number(b.size) }); }
        catch (e) { console.error("lesson.arrived", e); return fail("storage", 503); }
      }
      if (!/^[\w-]+\.\w+$/.test(path)) return fail("fields", 400);
      const { data } = await db.storage.from("lessons").info(path);
      return NextResponse.json({ ok: !!data && Number(data.size ?? data.metadata?.size) === Number(b.size) });
    }
    case "lesson.save": {
      const url = text(b.url, 1500), embed = url ? embedOf(url) : null, path = text(b.path, 150);
      if (url && !embed) return fail("link", 400);
      const size = splitSize(path);
      if (size) {
        if (embed || size !== b.size || !canSplit(text(b.type, 80), size)) return fail("fields", 400);
        try {
          if ((await storedParts(path)).length !== countParts(size)) return fail("incomplete", 409);
        } catch { return fail("storage", 503); }
      }
      if (!embed && isS3(path)) {
        const bytes = Number(b.size);
        if (bytes > SINGLE_BYTES && !canSplit(text(b.type, 80), bytes)) return fail("fields", 400);
        try { if (!(bytes > 0) || (await s3Size(path)) !== bytes) return fail("incomplete", 409); }
        catch (e) { console.error("lesson.save", e); return fail("storage", 503); }
      } else if (!size && !embed && !/^[\w-]+\.\w+$/.test(path)) return fail("fields", 400);
      const type = text(b.type, 80), own = details(b);
      if (Array.isArray(b.clips)) {
        try { if (!(own.clips = await clipsOf(b.clips, Number(b.id)))) return fail("incomplete", 409); }
        catch (e) { console.error("lesson.clips", e); return fail("storage", 503); }
      }
      const source = {
        file_size: embed ? null : Number(b.size) || null,
        kind: embed || type.startsWith("video/") ? "video" : "document",
        video_url: embed, storage_path: embed ? null : path, mime_type: embed ? null : type || null, file_name: embed ? null : text(b.name, 200) || null,
      };
      if (Number(b.id)) {
        const { data: old, error: previousError } = await db.from("lessons").select("storage_path, video_url, file_id, file_size").eq("id", Number(b.id)).maybeSingle();
        if (previousError || !old) return fail("lesson", 404);
        const first = old && !isPlayable(old) ? { published_at: new Date().toISOString() } : {}; // урок ждал видео и вышел сейчас
        const { error } = await db.from("lessons").update({ ...source, ...own, ...first }).eq("id", Number(b.id));
        if (error) return dbFail("lesson.save", error);
        // Большие файлы не трогаем: тот же файл может стоять и в другом уроке
        if (isS3(old.storage_path)) {
          if (!old.storage_path.startsWith("tw/big/") && old.storage_path !== source.storage_path) await s3Remove(old.storage_path).catch((e) => console.error("remove", e));
        } else if (old?.storage_path && !splitSize(old.storage_path) && old.storage_path !== source.storage_path) await db.storage.from("lessons").remove([old.storage_path]);
        return NextResponse.json({ ok: true });
      }
      if (!Number(b.post) || !(Number(b.position) > 0)) return fail("fields", 400);
      const { data, error } = await db.from("lessons").insert({
        ...source, ...own, post_message_id: Number(b.post), position: Math.floor(Number(b.position)),
        source_chat_id: UPLOADED, source_msg_id: Date.now(),
      }).select("id").single();
      return error ? dbFail("lesson.save", error) : NextResponse.json({ ok: true, id: data.id });
    }
    // Порядок уроков в блоке: полный список, как он стоит в админке
    case "lesson.order": {
      const order = Array.isArray(b.order) ? b.order.map(Number) : [];
      if (!order.length || order.length > 1000 || !order.every((n) => Number.isSafeInteger(n) && n) || new Set(order).size !== order.length) return fail("fields", 400);
      const { data, error } = await db.from("posts").update({ lesson_order: order }).eq("id", Number(b.id)).select("id").maybeSingle();
      return error ? dbFail("lesson.order", error) : data ? NextResponse.json({ ok: true }) : fail("fields", 404);
    }
    // Перенос уроков в другие курсы. Место и ключ урока прежние, меняется только курс, где он показан: отметки, файлы и задание остаются при нём
    case "lesson.move": {
      const moves = Array.isArray(b.moves) ? (b.moves as { id?: unknown; post?: unknown }[]).map((x) => ({ id: Number(x?.id), post: Number(x?.post) })) : [];
      if (!moves.length || moves.length > 300 || !moves.every((x) => Number.isSafeInteger(x.id) && x.id > 0 && Number.isSafeInteger(x.post) && x.post)) return fail("fields", 400);
      const to = [...new Set(moves.map((x) => x.post))];
      const [posts, rows] = await Promise.all([
        db.from("posts").select("message_id").in("message_id", to).not("hidden", "is", true),
        db.from("lessons").select("id, post_message_id").in("id", moves.map((x) => x.id)),
      ]);
      if (posts.error || rows.error) return dbFail("lesson.move", (posts.error || rows.error)!);
      const home = new Map(rows.data.map((r) => [Number(r.id), Number(r.post_message_id)]));
      if (posts.data.length !== to.length || !moves.every((x) => home.has(x.id))) return fail("lesson", 404);
      // Вернулся в свой курс: метка больше не нужна. Повтор того же запроса ничего не меняет
      const groups = new Map<number | null, number[]>();
      for (const x of moves) { const at = home.get(x.id) === x.post ? null : x.post; groups.set(at, [...(groups.get(at) || []), x.id]); }
      for (const [shown_in, ids] of groups) {
        const { error } = await db.from("lessons").update({ shown_in }).in("id", ids);
        if (error) return dbFail("lesson.move", error);
      }
      return NextResponse.json({ ok: true });
    }
    // Урок без файла: текстовый или запланированный, с описанием и датой выхода
    case "lesson.plan": {
      const own = details(b);
      if (!own.title || !Number(b.post) || !(Number(b.position) > 0) || (b.kind === "text" && !own.description)) return fail("lesson", 400);
      const { data, error } = await db.from("lessons").insert({
        ...own, kind: b.kind === "text" ? "text" : "video", hidden: b.hidden === true, post_message_id: Number(b.post), position: Math.floor(Number(b.position)),
        source_chat_id: UPLOADED, source_msg_id: Date.now(),
      }).select("id").single();
      return error ? dbFail("lesson.plan", error) : NextResponse.json({ ok: true, id: data.id });
    }
    case "lesson.update": {
      const patch = details(b);
      if (Array.isArray(b.clips)) {
        try { if (!(patch.clips = await clipsOf(b.clips, Number(b.id)))) return fail("incomplete", 409); }
        catch (e) { console.error("lesson.clips", e); return fail("storage", 503); }
      }
      if (b.kind === "text") {
        if (!patch.description) return fail("lesson", 400);
        patch.kind = "text";
      }
      if (typeof b.hidden === "boolean") patch.hidden = b.hidden;
      if (!Object.keys(patch).length) return fail("fields", 400);
      const { error } = await db.from("lessons").update(patch).eq("id", Number(b.id));
      return error ? dbFail("lesson.update", error) : NextResponse.json({ ok: true });
    }
    // Переезд в Timeweb: что осталось, копирование по частям, замена адреса в уроках
    case "storage.left":
    case "storage.copy":
    case "storage.relink":
      if (!s3Ready()) return NextResponse.json({ ready: false, left: [] });
      try {
        if (b.action === "storage.left") return NextResponse.json({ ready: true, left: await leftToMove(new URL(req.url).origin) });
        const from = text(b.from, 150);
        if (b.action === "storage.copy") return NextResponse.json(await copyPart(from, Number(b.index) || 0, text(b.session, 1000)));
        return (await relink(from)) ? NextResponse.json({ ok: true }) : fail("incomplete", 409);
      } catch (e) { console.error(b.action, e); return fail("storage", 503); }
  }
  return fail("action", 400);
}
