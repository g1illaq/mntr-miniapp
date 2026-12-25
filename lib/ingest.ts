import { getServiceClient } from "@/lib/supabase";
import { CHANNEL_ID } from "@/lib/library";
import { stripEmoji } from "@/lib/text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type TgMessage = any;

const BOT_TOKEN = () => process.env.BOT_TOKEN!;

export function extractHashtags(text: string): string[] {
  return (text.match(/#[\wа-яА-ЯёЁ]+/g) || []).map((t) => t.toLowerCase());
}

export async function tg(method: string, params: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return res.json();
}

// Скачиваем файл из Telegram и кладем в публичный бакет covers (обложки и превью уроков)
export async function storeImage(fileId: string, name: string): Promise<string | null> {
  try {
    const file = await tg("getFile", { file_id: fileId });
    if (!file.ok) return null;
    const img = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN()}/${file.result.file_path}`);
    if (!img.ok) return null;
    const db = getServiceClient();
    await db.storage.createBucket("covers", { public: true }).catch(() => {});
    await db.storage.from("covers").upload(`${name}.jpg`, await img.arrayBuffer(), {
      contentType: "image/jpeg",
      upsert: true,
    });
    return db.storage.from("covers").getPublicUrl(`${name}.jpg`).data.publicUrl;
  } catch {
    return null;
  }
}

function mediaOf(msg: TgMessage) {
  if (msg.video) return { kind: "video", file: msg.video, thumb: msg.video.thumbnail };
  if (msg.animation) return null;
  if (msg.audio) return { kind: "document", file: msg.audio, thumb: null };
  if (msg.document) return { kind: /^video\//.test(msg.document.mime_type || "") ? "video" : "document", file: msg.document, thumb: msg.document.thumbnail };
  return null;
}

function lessonTitle(text: string, fallback: string): { title: string; description: string | null } {
  const lines = text.split("\n").map(stripEmoji).filter((l) => l && !/^#/.test(l));
  if (!lines.length) return { title: fallback, description: null };
  return { title: lines[0].slice(0, 120), description: lines.slice(1).join("\n") || null };
}

export async function saveLesson(postMessageId: number, chatId: number, msg: TgMessage): Promise<boolean> {
  const media = mediaOf(msg);
  if (!media) return false;
  const text = msg.caption || "";
  const fallback = media.kind === "document" ? media.file.file_name || "Материал урока" : "Урок";
  const { title, description } = lessonTitle(text, fallback);
  const thumbUrl = media.thumb ? await storeImage(media.thumb.file_id, `lesson-${Math.abs(chatId)}-${msg.message_id}`) : null;

  return upsertLesson(postMessageId, chatId, msg.message_id, {
    kind: media.kind,
    title,
    description,
    file_id: media.file.file_id,
    file_unique_id: media.file.file_unique_id,
    file_size: media.file.file_size ?? null,
    mime_type: media.file.mime_type ?? null,
    file_name: media.file.file_name ?? null,
    duration: media.file.duration ?? null,
    thumb_url: thumbUrl,
  });
}

// Текстовый урок или подборка ссылок из комментариев
export async function saveTextLesson(postMessageId: number, chatId: number, msg: TgMessage): Promise<boolean> {
  const { title, description } = lessonTitle(msg.text || "", "Материал");
  return upsertLesson(postMessageId, chatId, msg.message_id, { kind: "text", title, description: description || msg.text });
}

// Повторный импорт обновляет только файл: название, тему и порядок могли поправить в админке
async function upsertLesson(postMessageId: number, chatId: number, msgId: number, row: Record<string, unknown>): Promise<boolean> {
  const db = getServiceClient();
  const { data: old } = await db.from("lessons").select("id").eq("source_chat_id", chatId).eq("source_msg_id", msgId).maybeSingle();
  const { error } = old
    ? row.file_id ? await db.from("lessons").update({ file_id: row.file_id, file_size: row.file_size }).eq("id", old.id) : { error: null }
    : await db.from("lessons").insert({ ...row, post_message_id: postMessageId, source_chat_id: chatId, source_msg_id: msgId });
  if (error) console.error("saveLesson:", error.message);
  return !error;
}

// Пост канала (или его копия, пересланная владельцем боту)
export async function saveChannelPost(msg: TgMessage, messageId = msg.message_id, date = msg.date) {
  const content: string = msg.text || msg.caption || "";
  const media = mediaOf(msg);
  if (!content.trim() && !media) return;

  let photoUrl: string | null = null;
  if (msg.photo?.length) photoUrl = await storeImage(msg.photo[msg.photo.length - 1].file_id, String(messageId));
  else if (media?.thumb) photoUrl = await storeImage(media.thumb.file_id, String(messageId));

  const row: Record<string, unknown> = {
    message_id: messageId,
    caption: content || "Видео",
    hashtags: extractHashtags(content),
    published_at: new Date(date * 1000).toISOString(),
  };
  if (photoUrl) row.photo_url = photoUrl;
  await getServiceClient().from("posts").upsert(row, { onConflict: "message_id" });

  // Видео прямо в посте — это материал из одного урока
  if (media && messageId < 1_000_000) await saveLesson(messageId, CHANNEL_ID, { ...msg, message_id: messageId });
}

// Копия поста канала в чате обсуждений: запоминаем связку, чтобы привязывать комментарии
export async function linkDiscussion(msg: TgMessage) {
  const channelMsgId = msg.forward_origin?.message_id ?? msg.forward_from_message_id;
  if (!channelMsgId) return;
  await getServiceClient().from("posts").update({ discussion_msg_id: msg.message_id }).eq("message_id", channelMsgId);
}

export function channelPostIdOfReply(msg: TgMessage): number | null {
  const r = msg.reply_to_message;
  return (
    r?.forward_origin?.message_id ??
    r?.forward_from_message_id ??
    r?.reply_to_message?.forward_origin?.message_id ??
    r?.reply_to_message?.forward_from_message_id ??
    null
  );
}
