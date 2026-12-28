import { NextResponse } from "next/server";
import { OWNER_IDS } from "@/lib/auth";
import { botSecret, callBot, congrats, SITE, welcome } from "@/lib/bot";
import type { BotPreview, BotState } from "@/lib/community";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import { OPEN_TO_ALL } from "@/lib/open";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const AHMAD = 544665327;
const HOOK = `${SITE}/api/bot`;

async function stateOf(token: string): Promise<BotState> {
  const [me, hook] = await Promise.all([callBot<{ username: string }>(token, "getMe"), callBot<{ url: string }>(token, "getWebhookInfo")]);
  if (!me.ok || !hook.ok) throw new Error("telegram");
  const url = hook.result?.url || "";
  // Полный адрес не показываем: в чужом адресе может лежать ключ
  let other = "";
  if (url && url !== HOOK) try { other = new URL(url).host; } catch { other = "другой адрес"; }
  return { key: true, open: OPEN_TO_ALL, name: me.result!.username, on: url === HOOK, other };
}

export async function GET(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return NextResponse.json({ key: false, open: OPEN_TO_ALL, name: "", on: false, other: "" } satisfies BotState);
  try { return NextResponse.json(await stateOf(token)); } catch { return fail("telegram", 503); }
}

// Показ до открытия: приветствие, поздравление после оплаты и кнопка «Открыть» только в чатах людей из таблицы testers. Ответы бота остальным не меняются
async function preview(token: string, me: number): Promise<NextResponse> {
  const { data, error } = await getServiceClient().from("testers").select("user_id").order("created_at");
  if (error) return dbFail("bot", error);
  const list: BotPreview["list"] = [];
  for (const { user_id: id } of data as { user_id: number }[]) {
    const hello = await callBot(token, "sendMessage", welcome(id, true)); // false: человек не запускал бота или остановил его
    if (hello.ok) await callBot(token, "sendMessage", congrats(id, new Date(Date.now() + 31 * 864e5).toISOString()));
    const menu = hello.ok && (await callBot(token, "setChatMenuButton", { chat_id: id, menu_button: { type: "web_app", text: "Открыть", web_app: { url: `${SITE}/next` } } })).ok;
    list.push({ who: id === me ? "Вам" : id === AHMAD ? "Ахмаду" : OWNER_IDS.includes(id) ? "Менеджеру" : `Аккаунту ${id}`, ok: menu });
  }
  return NextResponse.json({ list } satisfies BotPreview);
}

// Включает приветствие и кнопку «Открыть». Пока новая версия закрыта, не включается
export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return fail("key", 409);
  const b = (await req.json().catch(() => null)) as { replace?: unknown; preview?: unknown } | null;
  if (b?.preview !== true && !OPEN_TO_ALL) return fail("closed", 409);
  try {
    if (b?.preview === true) return OPEN_TO_ALL ? fail("open", 409) : await preview(token, user.id);
    const now = await stateOf(token);
    if (now.other && b?.replace !== now.other) return fail("busy", 409); // бот уже отвечает из другого сервиса
    const hook = await callBot(token, "setWebhook", { url: HOOK, secret_token: botSecret(token), allowed_updates: ["message"] });
    const menu = await callBot(token, "setChatMenuButton", { menu_button: { type: "web_app", text: "Открыть", web_app: { url: `${SITE}/` } } });
    if (!hook.ok || !menu.ok) return fail("telegram", 503);
    return NextResponse.json(await stateOf(token));
  } catch { return fail("telegram", 503); }
}
