import { NextResponse } from "next/server";
import { botSecret, callBot, SITE } from "@/lib/bot";
import type { BotState } from "@/lib/community";
import { fail, requireAdmin } from "@/lib/community-server";
import { OPEN_TO_ALL } from "@/lib/open";

export const dynamic = "force-dynamic";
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

// Включает приветствие и кнопку «Открыть». Пока новая версия закрыта, не включается
export async function POST(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const token = process.env.COMMUNITY_BOT_TOKEN;
  if (!token) return fail("key", 409);
  if (!OPEN_TO_ALL) return fail("closed", 409);
  const b = (await req.json().catch(() => null)) as { replace?: unknown } | null;
  try {
    const now = await stateOf(token);
    if (now.other && b?.replace !== now.other) return fail("busy", 409); // бот уже отвечает из другого сервиса
    const hook = await callBot(token, "setWebhook", { url: HOOK, secret_token: botSecret(token), allowed_updates: ["message"] });
    const menu = await callBot(token, "setChatMenuButton", { menu_button: { type: "web_app", text: "Открыть", web_app: { url: `${SITE}/` } } });
    if (!hook.ok || !menu.ok) return fail("telegram", 503);
    return NextResponse.json(await stateOf(token));
  } catch { return fail("telegram", 503); }
}
