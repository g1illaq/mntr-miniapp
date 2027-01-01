// Скрипт Telegram отдаём со своего адреса: если у человека не открывается telegram.org, приложение всё равно запустится.
// Раз в сутки сервер берёт свежую версию. Не получилось взять: остаётся прежняя
export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET() {
  const r = await fetch("https://telegram.org/js/telegram-web-app.js", { signal: AbortSignal.timeout(15000) });
  const code = r.ok ? await r.text() : "";
  if (!code.includes("WebApp") || !code.includes("initData")) throw new Error(`telegram script ${r.status}`);
  return new Response(code, { headers: { "Content-Type": "application/javascript; charset=utf-8" } });
}
