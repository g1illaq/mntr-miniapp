import { allRows } from "@/lib/all-rows";
import { callBot, SITE } from "@/lib/bot";
import { CAPTION_MAX, moscowToday, plainText, TEXT_MAX, WORKSHOP, type Broadcast } from "@/lib/community";
import type { GrantRow } from "@/lib/grants";
import { getServiceClient } from "@/lib/supabase";
import { isOurs, paidNow, type PaymentRow } from "@/lib/tribute";

export interface Letter { text: string; photo: string | null; button: Broadcast["button"] }
type Reply = { ok: boolean; error_code?: number; parameters?: { retry_after?: number }; result?: { photo?: { file_id: string }[] } };

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
const keyboard = (button: Letter["button"]) => button ? { inline_keyboard: [[button === "free"
  ? { text: `${WORKSHOP.days} дней бесплатно`, web_app: { url: `${SITE}/next?workshop=1` } }
  : { text: "Открыть приложение", web_app: { url: `${SITE}/` } }]] } : undefined;
export const fits = (x: { text: string; photo: unknown }) => { const n = plainText(x.text).trim().length; return n > 0 && n <= (x.photo ? CAPTION_MAX : TEXT_MAX); };

export function sendLetter(token: string, chat: number, x: Letter): Promise<Reply> {
  const reply_markup = keyboard(x.button);
  return x.photo
    ? callBot(token, "sendPhoto", { chat_id: chat, photo: x.photo, caption: html(x.text), parse_mode: "HTML", reply_markup }) as Promise<Reply>
    : callBot(token, "sendMessage", { chat_id: chat, text: html(x.text), parse_mode: "HTML", reply_markup, link_preview_options: { is_disabled: true } }) as Promise<Reply>;
}

// Новая картинка уходит файлом в чат админа. В ответ Telegram даёт её номер, с ним рассылка идёт без повторной загрузки
export async function sendNewPhoto(token: string, chat: number, x: Letter, image: Buffer): Promise<Reply> {
  const form = new FormData(), markup = keyboard(x.button);
  form.set("chat_id", String(chat)); form.set("caption", html(x.text)); form.set("parse_mode", "HTML");
  if (markup) form.set("reply_markup", JSON.stringify(markup));
  form.set("photo", new Blob([new Uint8Array(image)], { type: "image/jpeg" }), "photo.jpg");
  const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form, signal: AbortSignal.timeout(25000) });
  return r.json();
}

// Все, кого мы знаем: нажали «Старт», открыли приложение, заполнили анкету, оплатили или получили доступ
export async function audiences(): Promise<Map<string, Set<number>>> {
  const db = getServiceClient();
  const [visits, steps, members, payments, grants] = await Promise.all([
    allRows<{ user_id: number; source: string }>((a, b) => db.from("bot_visits").select("user_id,source").order("user_id").order("source").range(a, b)),
    allRows<{ user_id: number }>((a, b) => db.from("app_steps").select("user_id").order("user_id").order("step").range(a, b)),
    allRows<{ user_id: number; username: string | null }>((a, b) => db.from("members").select("user_id,username").order("id").range(a, b)),
    allRows<PaymentRow>((a, b) => db.from("payments").select("*").neq("period", "onetime").order("at", { ascending: false }).order("event_id", { ascending: false }).range(a, b)),
    allRows<Pick<GrantRow, "user_id" | "until">>((a, b) => db.from("access_grants").select("user_id,until").not("user_id", "is", null).order("id").range(a, b)),
  ]);
  const ours = new Map<number, PaymentRow[]>(), today = moscowToday();
  for (const p of payments) if (isOurs(p.subscription)) ours.set(p.user_id, [...(ours.get(p.user_id) || []), p]);
  const inside = new Set(grants.filter((g) => g.until >= today).map((g) => g.user_id as number));
  for (const [id, list] of ours) if (paidNow(list)) inside.add(id);
  const all = new Set([...visits, ...steps, ...members].map((x) => x.user_id).concat([...ours.keys()], grants.map((g) => g.user_id as number)));
  const out = new Map([["all", all], ["paid", new Set([...all].filter((id) => inside.has(id)))], ["unpaid", new Set([...all].filter((id) => !inside.has(id)))]]);
  for (const v of visits) out.set("s:" + v.source, (out.get("s:" + v.source) || new Set<number>()).add(v.user_id));
  return out;
}

const BATCH = 40, AT_ONCE = 20; // Telegram разрешает около 30 сообщений в секунду
// Отправляет следующую порцию. Возвращает, сколько секунд подождать, если Telegram попросил паузу
export async function sendBatch(token: string, id: string, x: Letter): Promise<number> {
  const db = getServiceClient();
  const { data: next, error } = await db.from("broadcast_people").select("user_id").eq("broadcast_id", id).eq("status", "pending").order("user_id").limit(BATCH);
  if (error) throw error;
  if (!next.length) return 0;
  // Берём людей в работу одним запросом: вторая открытая вкладка тех же не получит
  const took = await db.from("broadcast_people").update({ status: "sending" }).eq("broadcast_id", id).eq("status", "pending").in("user_id", next.map((r) => r.user_id)).select("user_id");
  if (took.error) throw took.error;
  const people = took.data.map((r) => r.user_id as number);
  let wait = 0;
  for (let i = 0; i < people.length; i += AT_ONCE) {
    const part = people.slice(i, i + AT_ONCE), done: Record<"sent" | "failed" | "pending", number[]> = { sent: [], failed: [], pending: [] }, began = Date.now();
    if (wait) done.pending = part;
    else await Promise.all(part.map(async (user) => {
      try {
        const r = await sendLetter(token, user, x);
        if (r.error_code === 429) { wait = Math.max(wait, r.parameters?.retry_after || 5); done.pending.push(user); }
        else done[r.ok ? "sent" : "failed"].push(user);
      } catch { done.failed.push(user); } // ответа нет: могло дойти, поэтому второй раз не пишем
    }));
    for (const status of ["sent", "failed", "pending"] as const) if (done[status].length) {
      const saved = await db.from("broadcast_people").update({ status }).eq("broadcast_id", id).in("user_id", done[status]);
      if (saved.error) throw saved.error;
    }
    if (!wait && i + AT_ONCE < people.length) await new Promise((r) => setTimeout(r, Math.max(0, 1000 - (Date.now() - began))));
  }
  return wait;
}
