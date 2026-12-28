import crypto from "crypto";
import { WORKSHOP } from "@/lib/community";
import { OPEN_TO_ALL } from "@/lib/open";
import { panelLink } from "@/lib/panel";

// Ответы бота. Старая ссылка "/" сама ведёт на новую версию, когда OPEN_TO_ALL = true
export const SITE = "https://mntr-miniapp.vercel.app";
const app = () => (OPEN_TO_ALL ? `${SITE}/` : `${SITE}/next`);

export async function callBot<T = unknown>(token: string, method: string, body: object = {}): Promise<{ ok: boolean; result?: T }> {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  return r.json();
}

// Telegram прикладывает этот код к каждому сообщению: так мы знаем, что пишет он, а не посторонний
export const botSecret = (token: string) => crypto.createHmac("sha256", token).update("webhook").digest("hex");
export function fromTelegram(req: Request, token: string): boolean {
  const got = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") || ""), want = Buffer.from(botSecret(token));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// offer: до открытия кнопка ведёт на витрину, какой её увидит человек без подписки
// workshop: человек пришёл по ссылке воркшопа, у него первые дни бесплатно
export const welcome = (chat: number, offer = false, workshop = false) => ({
  chat_id: chat,
  parse_mode: "HTML",
  text: [
    "<b>Mentor Community</b> — клуб, направленный на всестороннее развитие человека, эффективную и счастливую жизнь.",
    "",
    "<b>Материалы.</b> Онлайн-заработок и digital-навыки, финансовая грамотность, искусственный интеллект, личная эффективность, Soft Skills, биохакинг и здоровье, книжный клуб.",
    "",
    "<b>Система.</b> Каждый месяц посвящён одному навыку: цели, спринты и ежемесячный отчёт.",
    "",
    "<b>Окружение.</b> Нетворкинг, закрытые эфиры и разборы.",
    "",
    ...(workshop ? [`Участникам воркшопа первые <b>${WORKSHOP.days} дней бесплатно</b>.`, ""] : []),
    "<b>Мы можем больше.</b>",
  ].join("\n"),
  reply_markup: { inline_keyboard: [
    [{ text: "Открыть приложение", web_app: { url: workshop ? `${SITE}/next?workshop=1` : app() + (offer && !OPEN_TO_ALL ? "?offer=1" : "") } }],
  ] },
});

const dayMonth = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" }).replace(" г.", "");

// Поздравление после оплаты. Анкета открывается в приложении первой, пока человек её не заполнил
export const congrats = (chat: number, until: string | null, trial = false) => ({
  chat_id: chat,
  parse_mode: "HTML",
  text: [
    "🎉 <b>Поздравляем, вам открыт доступ в Mentor Community!</b>",
    ...(until ? ["", trial ? `Бесплатный период до <b>${dayMonth(until)}</b>, потом подписка продлится сама.` : `Подписка действует до <b>${dayMonth(until)}</b>.`] : []),
    "",
    "<b>С чего начать:</b>",
    "<b>1.</b> Откройте приложение",
    "<b>2.</b> Заполните анкету, это займёт <b>пару минут</b>",
    "<b>3.</b> Поставьте <b>цель на месяц</b> и выберите первый урок",
    "",
    "После анкеты откроются уроки, чаты и люди, которые помогут с вашей задачей.",
  ].join("\n"),
  reply_markup: { inline_keyboard: [[{ text: "Войти в комьюнити", web_app: { url: app() } }]] },
});

// Только личный чат редактора: внутри ссылка для входа без пароля
export const adminLinks = (editor: number) => ({
  chat_id: editor,
  text: "Админка: аналитика, участники, материалы и календарь.\n\nСсылка для компьютера работает 10 минут и открывает админку без пароля. Никому её не пересылайте.",
  link_preview_options: { is_disabled: true },
  reply_markup: { inline_keyboard: [
    [{ text: "Открыть в Telegram", web_app: { url: `${SITE}/next?admin=1` } }],
    [{ text: "Открыть на компьютере", url: panelLink(editor) }],
  ] },
});
export const fromWorkshop = (text: string) => /^\/start workshop$/i.test(text.trim());
export const wantsAdmin = (text: string) => /^\/(admin|start panel)(@\w+)?$/i.test(text.trim());
