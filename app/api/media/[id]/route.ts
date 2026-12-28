import { splitSize } from "@/lib/parts";
import { playParts } from "@/lib/part-stream";
import { getServiceClient } from "@/lib/supabase";
import { readTask } from "@/lib/homework-store";
import { isPlayable } from "@/lib/library";
import { isS3, viewUrl } from "@/lib/media-s3";
import { fileKind } from "@/lib/homework";
import { LINK_TTL, mediaAllowed } from "@/lib/video";

export const dynamic = "force-dynamic";

// Проксируем видео урока из Telegram, чтобы токен бота не попадал в браузер.
// Range пробрасываем — так работает перемотка в плеере.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!mediaAllowed(Number(id), new URL(req.url).searchParams)) return new Response("Ссылка устарела", { status: 403 });
  const { data: lesson } = await getServiceClient()
    .from("lessons")
    .select("file_id, mime_type, storage_path, hidden, post_message_id, shown_in, kind, file_size, video_url")
    .eq("id", Number(id))
    .single();
  if (lesson?.hidden) return new Response(null, { status: 404 });
  const attachment = new URL(req.url).searchParams.get("attachment");
  if (attachment) {
    if (!lesson || (lesson.kind !== "text" && !isPlayable(lesson))) return new Response(null,{status:404});
    const db = getServiceClient();
    const { data: post } = await db.from("posts").select("hidden").eq("message_id", lesson.shown_in ?? lesson.post_message_id).maybeSingle();
    if (!post || post.hidden) return new Response(null,{status:404});
    const task = await readTask(Number(id)).catch(()=>null);
    const file = task?.files.find(f=>f.path===attachment);
    if (!file) return new Response(null,{status:404});
    if (splitSize(file.path)) return playParts(req, file.path, "application/pdf");
    const inline = /\.pdf$/i.test(file.name) || fileKind(file.name) !== "file";
    const seconds = ["video", "audio"].includes(fileKind(file.name)) ? LINK_TTL : 300; // длинную запись смотрят с паузами
    if (isS3(file.path)) return new Response(null,{status:302, headers:{Location:await viewUrl(file.path, LINK_TTL, inline ? undefined : file.name),"Cache-Control":"private, no-store"}});
    const {data} = await db.storage.from("lessons").createSignedUrl(file.path, seconds, inline ? {} : {download:file.name});
    return data ? new Response(null,{status:302, headers:{Location:data.signedUrl,"Cache-Control":"private, no-store"}}) : new Response(null,{status:503});
  }
  if (isS3(lesson?.storage_path)) return new Response(null, { status: 302, headers: { Location: await viewUrl(lesson.storage_path, LINK_TTL), "Cache-Control": "private, no-store" } });
  if (lesson?.storage_path && splitSize(lesson.storage_path)) return playParts(req, lesson.storage_path, lesson.mime_type);
  if (!lesson?.file_id) return new Response("Урок не найден", { status: 404 });

  const token = process.env.BOT_TOKEN!;
  const file = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(lesson.file_id)}`).then((r) => r.json());
  if (!file.ok) return new Response("Файл слишком большой для просмотра в приложении", { status: 413 });

  const range = req.headers.get("range");
  const upstream = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`, {
    headers: range ? { Range: range } : {},
  });

  const headers = new Headers();
  headers.set("Content-Type", lesson.mime_type || upstream.headers.get("content-type") || "video/mp4");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=3600");
  for (const h of ["content-length", "content-range"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
