import { NextResponse } from "next/server";
import { EDITOR_IDS } from "@/lib/auth";
import { adminLinks, callBot, fromTelegram, wantsAdmin, welcome } from "@/lib/bot";
import { isWorkshopSource } from "@/lib/community";
import { learnMainChat } from "@/lib/main-chat";
import { OPEN_TO_ALL, PAY_PAUSE } from "@/lib/open";
import { saveVisit, sourceOf, type BotUser } from "@/lib/visits";

export const dynamic = "force-dynamic";

// Сообщения @mntrcomm_bot. Посты и уроки из канала собирает другой бот (/api/webhook), этот только встречает людей
export async function POST(req: Request) {
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return NextResponse.json({ ok: false }, { status: 503 });
  if (!fromTelegram(req, token)) return NextResponse.json({ ok: false }, { status: 401 });
  const update = (await req.json().catch(() => null)) as { message?: { text?: string; chat?: { id: number; type: string; title?: string }; from?: BotUser } } | null;
  const msg = update?.message, id = msg?.from?.id;
  if (msg?.chat && msg.chat.type !== "private") {
    try { await learnMainChat(token, msg.chat); } catch { console.error("bot: чат не записан"); }
    return NextResponse.json({ ok: true });
  }
  if (!msg?.chat || msg.chat.type !== "private" || !id) return NextResponse.json({ ok: true });
  const editor = EDITOR_IDS.includes(id), text = msg.text || "";
  const source = editor && wantsAdmin(text) ? null : sourceOf(text);
  try {
    if (editor && wantsAdmin(text)) await callBot(token, "sendMessage", adminLinks(id));
    else if (!PAY_PAUSE && (OPEN_TO_ALL || editor) && /^\/(start|help)\b/i.test(text.trim())) await callBot(token, "sendMessage", welcome(msg.chat.id, false, isWorkshopSource(source || "")));
  } catch { console.error("bot: ответ не отправлен"); } // Telegram не ждёт: иначе он пришлёт то же сообщение ещё раз
  // Сначала ответ человеку, потом запись для админки: сбой базы приветствию не мешает
  if (source !== null) try { await saveVisit(msg.from!, source); } catch { console.error("bot: визит не записан"); }
  return NextResponse.json({ ok: true });
}
