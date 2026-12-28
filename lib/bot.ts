import crypto from "crypto";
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
export const welcome = (chat: number, offer = false) => ({
  chat_id: chat,
  parse_mode: "HTML",
  text: [
    "Это приложение <b>Mentor Community</b>, сообщества, где личный и профессиональный рост идёт <b>по системе</b>.",
    "",
    "<b>Внутри:</b>",
    "• <b>10 тем</b> с уроками: цели, финансы, ИИ, маркетинг, Коран",
    "• <b>1 цель</b> на месяц и план по неделям",
    "• <b>21 день</b> спринта с планом и отчётом",
    "• <b>1 общий созвон</b> каждый месяц: вопросы, ответы, советы от Ахмада",
    "• чаты и люди, которые помогут с вашей задачей",
    "",
    "Откройте приложение и посмотрите, как всё устроено:",
  ].join("\n"),
  reply_markup: { inline_keyboard: [
    [{ text: "Открыть приложение", web_app: { url: app() + (offer && !OPEN_TO_ALL ? "?offer=1" : "") } }],
    [{ text: "Канал Mentor Community", url: "https://t.me/mntrcomm" }],
  ] },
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
export const wantsAdmin = (text: string) => /^\/(admin|start panel)(@\w+)?$/i.test(text.trim());
