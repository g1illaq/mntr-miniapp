import { NextResponse } from "next/server";
import { EDITOR_IDS } from "@/lib/auth";
import { dbFail, fail, requireAdmin } from "@/lib/community-server";
import { PANEL_COOKIE, PANEL_DAYS, panelToken, panelUser } from "@/lib/panel";
import { PASSWORD_MIN } from "@/lib/panel-rules";
import { checkPassword, setPassword } from "@/lib/panel-password";

export const dynamic = "force-dynamic";
const COOKIE = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api" } as const;
const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");

// Вход: по паролю или по ключу из ссылки бота
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { key?: unknown; password?: unknown } | null;
  let id = panelUser("login", str(b?.key));
  if (!id && str(b?.password)) {
    try {
      const r = await checkPassword(str(b?.password));
      if (r !== "ok") return fail(r, r === "wait" ? 429 : 401);
      id = EDITOR_IDS[0];
    } catch (e) { return dbFail("panel", e as { message: string }); }
  }
  if (!id || !EDITOR_IDS.includes(id)) return fail("auth", 401);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PANEL_COOKIE, panelToken("session", id, PANEL_DAYS * 86400), { ...COOKIE, maxAge: PANEL_DAYS * 86400 });
  return res;
}

// Задать или сменить пароль может только тот, кто уже вошёл
export async function PUT(req: Request) {
  const user = requireAdmin(req);
  if (user instanceof NextResponse) return user;
  const b = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const password = str(b?.password);
  if (password.length < PASSWORD_MIN) return fail("short", 400);
  try { await setPassword(password); } catch (e) { return dbFail("panel", e as { message: string }); }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PANEL_COOKIE, "", { ...COOKIE, maxAge: 0 });
  return res;
}
