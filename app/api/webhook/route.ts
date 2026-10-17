import { NextRequest, NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { DISCUSSION_GROUP_ID } from "@/lib/library";
import {
  extractHashtags, saveChannelPost, saveLesson, linkDiscussion, channelPostIdOfReply,
} from "@/lib/ingest";

const BOT_TOKEN = process.env.BOT_TOKEN!;
const OWNER_ID = 7276417797;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // ── Канальный пост: текст, фото или видео ────────────────────────────
    const channelPost = body.channel_post || body.edited_channel_post;
    if (channelPost) await saveChannelPost(channelPost);

    const msg = body.message;
    if (!msg) return NextResponse.json({ ok: true });

    // ── /start и /help — приветствие для новых участников ────────────────
    if (msg.chat?.type === "private") {
      const cmd = (msg.text || "").trim().split(" ")[0].toLowerCase();

      if (cmd === "/id") {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: `Твой Telegram ID: ${msg.from?.id}`,
          }),
        });
        return NextResponse.json({ ok: true });
      }

      if (cmd === "/admin" && msg.from?.id === OWNER_ID) {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: "Админ-панель: загрузка уроков из комментариев и материалы",
            reply_markup: { inline_keyboard: [[{ text: "Открыть админку", web_app: { url: "https://mntr-miniapp.vercel.app/admin" } }]] },
          }),
        });
        return NextResponse.json({ ok: true });
      }

      if (cmd === "/start") {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            parse_mode: "HTML",
            text: `Привет, ${msg.from?.first_name || "друг"} 👋\n\nЭто бот <b>MNTR Community</b> — пространства для системного личного и профессионального развития.\n\n<b>MNTR</b> — это четыре направления развития:\n\n🧠 <b>M · Mind</b> — как ты думаешь, учишься и принимаешь решения\n🧭 <b>N · Navigation</b> — твои ценности, ориентиры и направление движения\n⚡ <b>T · Thrive</b> — энергия, восстановление и устойчивое состояние\n🎯 <b>R · Realization</b> — проекты, действия и реальные результаты\n\nКаждый месяц — одна тема, одна практика, одно движение вперёд.\n\n👇 Чтобы попасть в комьюнити:`,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📲 Открыть мини-приложение", web_app: { url: "https://mntr-miniapp.vercel.app" } }],
                [{ text: "📢 Канал MNTR Community", url: "https://t.me/mntrcomm" }],
              ],
            },
          }),
        });
        return NextResponse.json({ ok: true });
      }

      if (cmd === "/help") {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            parse_mode: "HTML",
            text: `<b>Что умеет этот бот:</b>\n\n/start — узнать о MNTR Community\n/about — как устроено сообщество\n\nВ мини-приложении:\n• Все курсы, подборки и уроки из канала\n• Отметки о пройденном с датой\n• Кольцо недели, серия и уровни\n• Заметки к урокам и избранное`,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📲 Открыть MNTR", web_app: { url: "https://mntr-miniapp.vercel.app" } }],
              ],
            },
          }),
        });
        return NextResponse.json({ ok: true });
      }

      if (cmd === "/about") {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            parse_mode: "HTML",
            text: `<b>О MNTR Community</b>\n\nMNTR — это не просто канал с контентом. Это среда, где участник движется по понятному маршруту:\n\n1️⃣ <b>Тема месяца</b> — один фокус на 30 дней\n2️⃣ <b>Материалы</b> — подборка по теме из четырёх направлений\n3️⃣ <b>Практика / спринт</b> — конкретное действие\n4️⃣ <b>Обсуждение</b> — разбор с сообществом\n5️⃣ <b>Личное движение</b> — трекинг и чек-ины\n\nНе просто знания — а система, которая помогает их применять.`,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📲 Открыть мини-приложение", web_app: { url: "https://mntr-miniapp.vercel.app" } }],
              ],
            },
          }),
        });
        return NextResponse.json({ ok: true });
      }
    }

    // ── Личное сообщение боту: перешли пост канала → бот сохраняет с фото ──
    if (msg.chat?.type === "private" && msg.from?.id === OWNER_ID) {
      const text = msg.text || msg.caption || "";
      if (!text.trim() || text.startsWith("/")) return NextResponse.json({ ok: true });

      // forward_from_message_id = реальный message_id поста в канале
      const channelMsgId = (msg.forward_origin?.message_id ?? msg.forward_from_message_id) as number | undefined;
      const msgId = channelMsgId ?? (msg.message_id + 1_000_000);

      const firstLine = text.split("\n")[0].replace(/[*_]/g, "").trim();
      await saveChannelPost(msg, msgId, msg.forward_date || msg.date);
      const photoUrl = msg.photo?.length || msg.video;
      const photoNote = photoUrl ? " + медиа" : "";
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: OWNER_ID,
          text: `✅ Сохранено${photoNote}: «${firstLine.slice(0, 50)}»\n🔗 t.me/c/3555330551/${msgId}`,
        }),
      });

      return NextResponse.json({ ok: true });
    }

    // ── Чат обсуждений: копии постов, уроки-видео и тексты уроков ─────────
    if (msg.chat?.id === DISCUSSION_GROUP_ID) {
      if (msg.is_automatic_forward) {
        await linkDiscussion(msg);
        return NextResponse.json({ ok: true });
      }

      const channelPostId = channelPostIdOfReply(msg);
      if (!channelPostId) return NextResponse.json({ ok: true });

      const isOwner = msg.from?.id === OWNER_ID;
      const isForwarded = !!msg.forward_origin || !!msg.forward_from_chat || !!msg.forward_from;

      // Видео и файлы от владельца/админов (или пересланные уроки) — это уроки курса
      if ((msg.video || msg.document) && (isOwner || isForwarded || msg.sender_chat)) {
        await saveLesson(channelPostId, DISCUSSION_GROUP_ID, msg);
        return NextResponse.json({ ok: true });
      }

      const commentText = msg.text || msg.caption || "";
      if (!commentText.trim()) return NextResponse.json({ ok: true });
      const isLesson = /урок\s*\d+|→\s*урок|блок\s*\d+/i.test(commentText);
      if (!isOwner && !isForwarded && !isLesson) return NextResponse.json({ ok: true });

      const supabase = getServiceClient();
      const { data: existing } = await supabase
        .from("posts")
        .select("body, hashtags")
        .eq("message_id", channelPostId)
        .single();

      const newBody = existing?.body ? existing.body + "\n\n" + commentText : commentText;
      const mergedTags = Array.from(new Set([...(existing?.hashtags || []), ...extractHashtags(commentText)]));
      await supabase.from("posts").update({ body: newBody, hashtags: mergedTags }).eq("message_id", channelPostId);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
