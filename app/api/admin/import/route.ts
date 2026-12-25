import { NextResponse } from "next/server";
import { ADMIN_IDS } from "@/lib/auth";
import { requireAdmin } from "@/lib/community-server";
import { CHANNEL_ID, DISCUSSION_GROUP_ID } from "@/lib/library";
import { saveChannelPost, saveLesson, saveTextLesson, tg } from "@/lib/ingest";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
  Импорт истории: Bot API не умеет читать старые сообщения, но умеет пересылать их по номеру.
  Бот пересылает сообщение чата обсуждений админу (без звука), читает его и сразу удаляет.
  В пересланной копии нет ответа «на какой пост», поэтому урок привязываем к последнему
  посту канала перед ним. Если урок добавили в старый пост позже, его переносят в админке.
*/
export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;

  const body = (await req.json()) as { from: number; to: number; currentPost: number | null };
  const from = Math.max(1, Math.floor(Number(body.from) || 1));
  const to = Math.min(from + 19, Math.floor(Number(body.to) || from));
  let post = Number(body.currentPost) || null;
  let found = 0, lessons = 0, posts = 0;
  const errors: string[] = [];

  // Бот должен состоять в чате обсуждений, иначе Telegram ответит отказом на каждый номер
  const chat = await tg("getChat", { chat_id: DISCUSSION_GROUP_ID });
  if (!chat.ok) return NextResponse.json({ error: "Бот @mntrapp_bot не состоит в чате обсуждений. Добавьте его администратором и запустите импорт снова." }, { status: 409 });

  const db = getServiceClient();
  for (let id = from; id <= to; id++) {
    const r = await tg("forwardMessage", { chat_id: user.id, from_chat_id: DISCUSSION_GROUP_ID, message_id: id, disable_notification: true });
    if (!r.ok) {
      if (r.error_code === 429) {
        await new Promise((res) => setTimeout(res, ((r.parameters?.retry_after ?? 3) + 0.5) * 1000));
        id--;
      } else if (r.error_code === 403) {
        return NextResponse.json({ error: "Бот не может писать вам в личку. Откройте @mntrapp_bot, нажмите «Начать» и повторите." }, { status: 409 });
      } else if (!/not found|can't be forwarded/i.test(r.description || "")) {
        errors.push(`${id}: ${r.description}`);
      }
      continue;
    }
    const m = r.result;
    await tg("deleteMessage", { chat_id: user.id, message_id: m.message_id });
    found++;

    const origin = m.forward_origin;
    if (origin?.type === "channel" && origin.chat?.id === CHANNEL_ID && origin.message_id) {
      post = origin.message_id as number;
      // Посты, которые уже есть в приложении, не трогаем
      const { data: known } = await db.from("posts").select("id").eq("message_id", post).maybeSingle();
      if (!known) { await saveChannelPost(m, post, origin.date); posts++; }
      await db.from("posts").update({ discussion_msg_id: id }).eq("message_id", post);
    } else if (post) {
      const fromTeam = origin?.type === "chat" || origin?.type === "channel" || (origin?.type === "user" && ADMIN_IDS.includes(origin.sender_user?.id));
      const isText = fromTeam && (m.text || "").trim().length > 60;
      if (m.video || m.document || m.audio ? await saveLesson(post, DISCUSSION_GROUP_ID, { ...m, message_id: id }) : isText && (await saveTextLesson(post, DISCUSSION_GROUP_ID, { ...m, message_id: id }))) lessons++;
    }
  }

  return NextResponse.json({ found, posts, lessons, currentPost: post, errors: errors.slice(0, 5) });
}
