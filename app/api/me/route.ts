import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";
import { canPass, NOTE_MIN } from "@/lib/gamification";
import { cleanRanges, joinRanges } from "@/lib/watch";
import { loadLibrary } from "@/lib/library";
import type { LessonState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = userFromRequest(req);
  if (!user?.verified) return NextResponse.json({ error: "Откройте приложение из Telegram" }, { status: 401 });

  const db = getServiceClient();
  const [lessonsRes, postsRes] = await Promise.all([
    db.from("lesson_progress").select("*").eq("user_id", user.id),
    db.from("completed_materials").select("post_id, completed_at").eq("user_id", user.id),
  ]);

  // Пустой ответ вместо ошибки выглядел бы так, будто человек ничего не прошёл
  if (lessonsRes.error || postsRes.error) return NextResponse.json({ error: "server" }, { status: 503 });
  const lessons: Record<string, LessonState> = {};
  for (const r of lessonsRes.data || []) {
    lessons[r.lesson_key] = {
      status: r.status,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      positionSec: r.position_sec || 0,
      note: r.note,
      watched: r.watched ?? undefined,
    };
  }
  const posts: Record<string, string> = {};
  for (const r of postsRes.data || []) posts[String(r.post_id)] = r.completed_at;

  return NextResponse.json({ lessons, posts, lessonsReady: true });
}

// 503: приложение само пришлёт отметку ещё раз
const saved = (error: unknown) => NextResponse.json({ ok: !error }, { status: error ? 503 : 200 });

type Body =
  | { type: "lesson"; key: string; postMessageId: number; state: LessonState | null }
  | { type: "post"; postId: number; done: boolean };

export async function POST(req: Request) {
  const user = userFromRequest(req);
  if (!user?.verified) return NextResponse.json({ error: "Откройте приложение из Telegram" }, { status: 401 });
  const body = (await req.json()) as Body;
  const db = getServiceClient();

  if (body.type === "post") {
    const res = body.done
      ? await db.from("completed_materials").upsert({ user_id: user.id, post_id: body.postId }, { onConflict: "user_id,post_id" })
      : await db.from("completed_materials").delete().eq("user_id", user.id).eq("post_id", body.postId);
    return saved(res.error);
  }

  if (body.type === "lesson") {
    if (!body.state) {
      // Дату первого прохождения оставляем: иначе урок можно отменить и получить баллы заново в другом месяце
      const res = await db.from("lesson_progress").update({ status: "started", note: null, position_sec: 0, watched: [] }).eq("user_id", user.id).eq("lesson_key", body.key);
      return saved(res.error);
    }
    const s = body.state;
    const old = await db.from("lesson_progress").select("status, completed_at, note_at, watched").eq("user_id", user.id).eq("lesson_key", body.key).maybeSingle();
    if (old.error) return NextResponse.json({ ok: false }, { status: 503 });
    const now = new Date().toISOString(), note = typeof s.note === "string" ? s.note.trim().slice(0, 4000) || null : null;
    const watched = joinRanges(old.data?.watched, cleanRanges(s.watched));
    const passed = old.data?.status === "completed"; // снять отметку можно только кнопкой «Отменить», не опоздавшим сохранением
    if (s.status === "completed" && !passed) {
      const library = await loadLibrary().catch(() => null);
      if (!library) return NextResponse.json({ ok: false }, { status: 503 });
      const lesson = library.flatMap((i) => i.lessons).find((l) => l.key === body.key);
      if (!lesson || !canPass(lesson, { watched, note })) return NextResponse.json({ ok: false, error: "watch" }, { status: 400 });
    }
    const res = await db.from("lesson_progress").upsert(
      {
        user_id: user.id,
        lesson_key: body.key,
        post_message_id: body.postMessageId,
        status: passed ? "completed" : s.status,
        position_sec: Math.round(s.positionSec || 0),
        watched,
        note,
        // Даты, по которым считается рейтинг, ставит сервер
        note_at: old.data?.note_at ?? ((note?.length ?? 0) >= NOTE_MIN ? now : null),
        started_at: s.startedAt,
        completed_at: old.data?.completed_at ?? (s.status === "completed" ? now : null),
        updated_at: now,
      },
      { onConflict: "user_id,lesson_key" }
    );
    if (res.error) console.error("lesson_progress:", res.error.message);
    return saved(res.error);
  }

  return NextResponse.json({ error: "Неизвестный тип" }, { status: 400 });
}
