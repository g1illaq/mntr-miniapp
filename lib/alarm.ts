import { after } from "next/server";
import { EDITOR_IDS } from "@/lib/auth";
import { callBot } from "@/lib/bot";

// Предупреждения о сбоях получает только Сафа, в личном чате с @mntrcomm_bot. В чат комьюнити ничего не пишем
export async function tellSafa(text: string): Promise<boolean> {
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return false;
  try { return (await callBot(token, "sendMessage", { chat_id: EDITOR_IDS[0], parse_mode: "HTML", text })).ok === true; }
  catch { return false; }
}

// Когда не отвечает сама база, проверка по расписанию тоже молчит: её запускает база. Поэтому сбои считает и сервер.
// Пишем, если за пять минут их набралось пять, и не чаще раза в час
const WINDOW = 5 * 60_000, ENOUGH = 5, QUIET = 60 * 60_000;
let fails: number[] = [], told = 0;
export function countFail() {
  const now = Date.now();
  fails = [...fails.filter((t) => now - t < WINDOW), now];
  if (fails.length < ENOUGH || now - told < QUIET) return;
  told = now;
  after(() => tellSafa("⚠️ <b>Миниап работает с перебоями</b>\n\nУ участников не загружаются данные. Если через <b>10 минут</b> не пройдёт, напишите Claude: «проверь миниап»."));
}
