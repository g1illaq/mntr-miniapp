import crypto from "crypto";

// Вход в админку из браузера. Бот присылает ссылку с ключом на 10 минут, ключ меняется на сессию в закрытой cookie
export const PANEL_COOKIE = "mntr_panel";
export const PANEL_DAYS = 7;
type Kind = "login" | "session";
const mac = (kind: Kind, id: number, exp: number) =>
  crypto.createHmac("sha256", process.env.BOT_TOKEN!).update(`panel:${kind}:${id}:${exp}`).digest("hex");

export function panelToken(kind: Kind, id: number, seconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `${id}.${exp}.${mac(kind, id, exp)}`;
}
export function panelUser(kind: Kind, token: string | undefined): number | null {
  const [, id, exp, sig] = /^(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(token || "") || [];
  if (!sig || Number(exp) <= Date.now() / 1000) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(mac(kind, Number(id), Number(exp)))) ? Number(id) : null;
}
export const panelLink = (id: number) => `https://mntr-miniapp.vercel.app/panel#key=${panelToken("login", id, 600)}`;
