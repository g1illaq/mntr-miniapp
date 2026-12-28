import { NextResponse } from "next/server";
import { requireAdmin, requireMember, fail } from "@/lib/community-server";
import { EDITOR_IDS } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase";
import { readTask, checkedTask, writeTask, countTasks } from "@/lib/homework-store";
import { LINK_TTL, mediaLink } from "@/lib/video";
import { isS3, viewUrl } from "@/lib/media-s3";
import { fileKind } from "@/lib/homework";
import { isPlayable } from "@/lib/library";

export const dynamic = "force-dynamic";
async function handle(req: Request) {
  const writing = req.method === "POST";
  const user = writing ? requireAdmin(req) : await requireMember(req);
  if (user instanceof NextResponse) return user;
  const editor = EDITOR_IDS.includes(user.id);
  const asked = new URL(req.url).searchParams.get("id");
  // Без номера урока: сводка по всем заданиям, только для админки
  if (!writing && asked === null) {
    const admin = requireAdmin(req);
    if (admin instanceof NextResponse) return admin;
    try {
      return NextResponse.json(await countTasks(), { headers: { "Cache-Control": "private, no-store" } });
    } catch {
      return fail("storage", 503);
    }
  }
  const id = Number(asked);
  if (!Number.isSafeInteger(id) || id < 1) return fail("lesson", 400);
  const db = getServiceClient();
  const { data: lesson, error } = await db
    .from("lessons")
    .select("post_message_id,shown_in,hidden,kind,file_id,file_size,video_url,storage_path")
    .eq("id", id)
    .maybeSingle();
  if (error) return fail("server", 503);
  if (!lesson || lesson.hidden || (!editor && lesson.kind !== "text" && !isPlayable(lesson)))
    return fail("lesson", 404);
  const { data: post } = await db.from("posts").select("hidden").eq("message_id", lesson.shown_in ?? lesson.post_message_id).maybeSingle();
  if (!post || post.hidden) return fail("lesson", 404);
  try {
    if (writing) {
      const task = await checkedTask(await req.json());
      if (!task) return fail("files", 400);
      await writeTask(id, task);
      return NextResponse.json({ ok: true });
    }
    const task = await readTask(id);
    const files = await Promise.all(task.files.map(async ({ name, size, path }) => ({
      name,
      size,
      ...(editor ? { path } : {}),
      // Из Timeweb файл идёт прямо в приложение, без пересадки через наш сервер
      url: isS3(path) ? await viewUrl(path, LINK_TTL, /\.pdf$/i.test(name) || fileKind(name) !== "file" ? undefined : name) : mediaLink(id, path),
    })));
    return NextResponse.json({ text: task.text, files, order: task.order }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return fail("storage", 503);
  }
}
export const GET = handle;
export const POST = handle;
