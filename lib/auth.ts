import crypto from "crypto";
import { PANEL_COOKIE, panelUser } from "@/lib/panel";

export const OWNER_IDS = [7276417797];
// Полный доступ к админке: Сафа и Ахмад (@makeev_ahmad), у остальных просмотр. Сафа первая: вход по паролю открывается от её имени
export const EDITOR_IDS = [172575833, 544665327];
// Команда: вне мест в рейтинге, видит все вопросы к созвону
export const ADMIN_IDS = [...OWNER_IDS, ...EDITOR_IDS];

export interface TgUser {
  id: number;
  first_name: string;
  username?: string;
  photo_url?: string;
  verified: boolean;
}

// Мини-апп может открываться из двух ботов (@mntrapp_bot и @mntrcomm_bot),
// поэтому подпись проверяем каждым известным токеном.
function botTokens(): string[] {
  return [process.env.BOT_TOKEN, process.env.COMMUNITY_BOT_TOKEN].filter(Boolean) as string[];
}

function isSigned(initData: string): boolean {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return false;
  params.delete("hash");
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  return botTokens().some((token) => {
    const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
    const expected = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
    return expected === hash;
  });
}

export function parseInitData(initData: string | null | undefined): TgUser | null {
  if (!initData) return null;
  try {
    const raw = new URLSearchParams(initData).get("user");
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (!user?.id) return null;
    return { ...user, verified: isSigned(initData) };
  } catch {
    return null;
  }
}

// Кто прислал запрос, если подпись Telegram верна. userId из тела запроса доверять нельзя: его может вписать кто угодно
export function signedUserId(req: Request): number | null {
  const user = userFromRequest(req);
  return user?.verified ? user.id : null;
}

export function isOwner(req: Request): boolean {
  const id = signedUserId(req);
  return id !== null && OWNER_IDS.includes(id);
}

export function userFromRequest(req: Request): TgUser | null {
  const signed = req.headers.get("x-telegram-init-data");
  if (signed) return parseInitData(signed);
  // Админка в браузере: сессия вместо подписи Telegram, только для тех, кто управляет материалами
  const id = panelUser("session", req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${PANEL_COOKIE}=([^;]+)`))?.[1]);
  return id && EDITOR_IDS.includes(id) ? { id, first_name: "", verified: true } : null;
}
