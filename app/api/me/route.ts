import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";
import type { LessonState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Откройте приложение из Telegram" }, { status: 401 });

  const db = getServiceClient();
  const [lessonsRes, postsRes] = await Promise.all([
    db.from("lesson_progress").select("*").eq("user_id", user.id),
    db.from("completed_materials").select("post_id, completed_at").eq("user_id", user.id),
  ]);

  const lessons: Record<string, LessonState> = {};
  for (const r of lessonsRes.error ? [] : lessonsRes.data || []) {
    lessons[r.lesson_key] = {
      status: r.status,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      positionSec: r.position_sec || 0,
      note: r.note,
    };
  }
  const posts: Record<string, string> = {};
  for (const r of postsRes.data || []) posts[String(r.post_id)] = r.completed_at;

  return NextResponse.json({ lessons, posts, lessonsReady: !lessonsRes.error });
}

type Body =
  | { type: "lesson"; key: string; postMessageId: number; state: LessonState | null }
  | { type: "post"; postId: number; done: boolean };

export async function POST(req: Request) {
  const user = userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Откройте приложение из Telegram" }, { status: 401 });
  const body = (await req.json()) as Body;
  const db = getServiceClient();

  if (body.type === "post") {
    const res = body.done
      ? await db.from("completed_materials").upsert({ user_id: user.id, post_id: body.postId }, { onConflict: "user_id,post_id" })
      : await db.from("completed_materials").delete().eq("user_id", user.id).eq("post_id", body.postId);
    return NextResponse.json({ ok: !res.error });
  }

  if (body.type === "lesson") {
    if (!body.state) {
      const res = await db.from("lesson_progress").delete().eq("user_id", user.id).eq("lesson_key", body.key);
      return NextResponse.json({ ok: !res.error });
    }
    const s = body.state;
    const res = await db.from("lesson_progress").upsert(
      {
        user_id: user.id,
        lesson_key: body.key,
        post_message_id: body.postMessageId,
        status: s.status,
        position_sec: Math.round(s.positionSec || 0),
        note: s.note,
        started_at: s.startedAt,
        completed_at: s.completedAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,lesson_key" }
    );
    if (res.error) console.error("lesson_progress:", res.error.message);
    return NextResponse.json({ ok: !res.error });
  }

  return NextResponse.json({ error: "Неизвестный тип" }, { status: 400 });
}
