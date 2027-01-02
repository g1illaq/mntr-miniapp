import { EDITOR_IDS, OWNER_IDS } from "@/lib/auth";
import { callBot } from "@/lib/bot";
import { getServiceClient } from "@/lib/supabase";

// Главный чат комьюнити открывает приложение: кто в нём состоит, того впускаем. Вышел или удалён из чата: доступ закрывается сам
// Номер чата Telegram даёт только боту, который в нём стоит, поэтому запоминаем его по первому сообщению. Лежит в chat_links под этим именем
const KEY = "general_id";
const IN_CHAT = ["creator", "administrator", "member"];
interface Member { status: string; is_member?: boolean }
export interface GroupChat { id: number; type: string; title?: string }
type Reply = { ok: boolean; result?: Member; error_code?: number };

const inside = (m?: Member) => !!m && (IN_CHAT.includes(m.status) || (m.status === "restricted" && !!m.is_member));
const runs = (m?: Member) => m?.status === "creator" || m?.status === "administrator";
const memberOf = (token: string, chat: number, user: number) => callBot<Member>(token, "getChatMember", { chat_id: chat, user_id: user }) as Promise<Reply>;

let known: number | null = null;
async function mainChat(): Promise<number | null> {
  if (known) return known;
  const { data, error } = await getServiceClient().from("chat_links").select("url").eq("name", KEY).maybeSingle<{ url: string }>();
  if (error) throw new Error(error.message);
  return (known = Number(data?.url) || null);
}

export async function inMainChat(userId: number): Promise<boolean> {
  const token = process.env.COMMUNITY_BOT_TOKEN, chat = await mainChat();
  if (!token || !chat) return false;
  const r = await memberOf(token, chat, userId);
  if (r.ok) return inside(r.result);
  // 400: такого человека в чате нет. Остальное сбой Telegram: пусть человек попробует ещё раз, а не увидит отказ
  if (r.error_code === 400) return false;
  throw new Error(`telegram ${r.error_code}`);
}

// Для админки: кто из этих людей сейчас в чате. Telegram просит не частить, поэтому спрашиваем по 20 человек. Кого не узнали, пропускаем
export async function whoInMainChat(ids: number[]): Promise<Record<number, boolean>> {
  const out: Record<number, boolean> = {};
  if (!process.env.COMMUNITY_BOT_TOKEN || !(await mainChat())) return out;
  for (let i = 0; i < ids.length; i += 20)
    await Promise.all(ids.slice(i, i + 20).map(async (id) => { try { out[id] = await inMainChat(id); } catch { /* покажем без отметки */ } }));
  return out;
}

// Сколько людей в главном чате, без нашего бота. null: Telegram не ответил
export async function mainChatSize(): Promise<number | null> {
  try {
    const token = process.env.COMMUNITY_BOT_TOKEN, chat = await mainChat();
    if (!token || !chat) return null;
    const r = (await callBot<number>(token, "getChatMemberCount", { chat_id: chat })) as { ok: boolean; result?: number };
    return r.ok && r.result ? r.result - 1 : null;
  } catch { return null; }
}

// Бота может добавить к себе кто угодно, поэтому чат запоминаем, только если им управляет Сафа и бот в нём администратор
export async function learnMainChat(token: string, chat: GroupChat): Promise<void> {
  if (chat.type !== "supergroup" && chat.type !== "group") return;
  if (!/mentor\s*community|mntr/i.test(chat.title || "") || (await mainChat())) return;
  const [bot, ...ours] = await Promise.all([Number(token.split(":")[0]), ...EDITOR_IDS, ...OWNER_IDS].map((id) => memberOf(token, chat.id, id)));
  if (!runs(bot.result) || !ours.some((x) => runs(x.result))) return;
  const { error } = await getServiceClient().from("chat_links").insert({ name: KEY, url: String(chat.id) });
  if (error) throw new Error(error.message);
}
