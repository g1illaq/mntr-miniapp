import { NextResponse } from "next/server";
import { OWNER_IDS, userFromRequest } from "@/lib/auth";
import { DISCUSSION_GROUP_ID } from "@/lib/library";
import { saveChannelPost, saveLesson, tg } from "@/lib/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
  Импорт истории: Bot API не умеет читать старые сообщения, но умеет пересылать их по номеру.
  Бот пересылает сообщение чата обсуждений владельцу (без звука), читает его и сразу удаляет.
  В пересланной копии нет ответа «на какой пост», поэтому видео привязываем к последнему
  посту канала перед ним — уроки обычно выкладываются сразу под постом курса.
*/
export async function POST(req: Request) {
  const user = userFromRequest(req);
  if (!user || !OWNER_IDS.includes(user.id) || !user.verified) {
    return NextResponse.json({ error: "Импорт доступен только владельцу из Telegram" }, { status: 403 });
  }

  const { from, to, currentPost } = (await req.json()) as { from: number; to: number; currentPost: number | null };
  let post = currentPost;
  let found = 0, lessons = 0, posts = 0;
  const errors: string[] = [];

  for (let id = from; id <= to; id++) {
    const r = await tg("forwardMessage", {
      chat_id: user.id,
      from_chat_id: DISCUSSION_GROUP_ID,
      message_id: id,
      disable_notification: true,
    });
    if (!r.ok) {
      if (r.error_code === 429) {
        await new Promise((res) => setTimeout(res, ((r.parameters?.retry_after ?? 3) + 0.5) * 1000));
        id--;
      } else if (!/not found|can't be forwarded/i.test(r.description || "")) {
        errors.push(`${id}: ${r.description}`);
      }
      continue;
    }
    const m = r.result;
    await tg("deleteMessage", { chat_id: user.id, message_id: m.message_id });
    found++;

    const origin = m.forward_origin;
    if (origin?.type === "channel" && origin.message_id) {
      post = origin.message_id;
      await saveChannelPost(m, origin.message_id, origin.date);
      posts++;
    } else if ((m.video || m.document) && post) {
      if (await saveLesson(post, DISCUSSION_GROUP_ID, { ...m, message_id: id })) lessons++;
    }
  }

  return NextResponse.json({ found, posts, lessons, currentPost: post, errors: errors.slice(0, 5) });
}
