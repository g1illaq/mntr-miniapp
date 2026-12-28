"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import type { CommunityState } from "@/lib/community";
import { PASSWORD_MIN } from "@/lib/panel-rules";
import type { LibraryItem } from "@/lib/types";
import { Workspace } from "./Workspace";
import { Ctx, type AppCtx, type Route } from "./ctx";
import { m } from "./dawn";
import { Mark } from "./Ring";


const BOT = "https://t.me/mntrcomm_bot?start=panel";

// Вход по паролю
function Login() {
  const [password, setPassword] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    const r = await api("/api/panel", { method: "POST", body: JSON.stringify({ password }) }).catch(() => null);
    if (r?.ok) return location.reload();
    setBusy(false);
    setError(r?.status === 401 ? "Пароль не подошёл" : r?.status === 429 ? "Слишком много попыток. Подождите 15 минут или войдите через бота" : "Не получилось войти. Проверьте интернет и повторите");
  };
  return (
    <>
      <form className={m("stack")} onSubmit={submit}>
        <label className={m("f")}>Пароль<input type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <small className={m("err")} role="alert">{error}</small>}
        <button className={m("main")} disabled={busy || !password}>{busy ? "Входим…" : "Войти"}</button>
      </form>
      <p style={{ margin: "18px 0 10px", color: "var(--soft)", fontSize: 14 }}>Пароля ещё нет или забыли его? Напишите боту /admin и нажмите «Открыть на компьютере».</p>
      <a className={m("pill")} href={BOT} target="_blank" rel="noreferrer">Войти через бота</a>
    </>
  );
}

function PasswordForm() {
  const [open, setOpen] = useState(false), [password, setPassword] = useState(""), [note, setNote] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api("/api/panel", { method: "PUT", body: JSON.stringify({ password }) }).catch(() => null);
    if (r?.ok) { setOpen(false); setPassword(""); setNote("Пароль сохранён"); } else setNote("Не сохранилось. Попробуйте ещё раз");
  };
  return (
    <>
      {open ? (
        <form className={m("stack")} onSubmit={submit}>
          <label className={m("f")}>Новый пароль<input type="password" name="new-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <small>Не короче {PASSWORD_MIN} знаков</small>
          <button className={m("main")} disabled={password.length < PASSWORD_MIN}>Сохранить пароль</button>
        </form>
      ) : <button className={m("link")} onClick={() => { setOpen(true); setNote(""); }}>Задать пароль для входа</button>}
      {note && <small role="status" style={{ padding: "0 18px" }}>{note}</small>}
    </>
  );
}

// Браузерная панель использует ту же библиотеку и редактор уроков, что и Telegram.
export function Panel() {
  const [access, setAccess] = useState<"loading" | "ok" | "out" | "failed">("loading");
  const [state, setState] = useState<CommunityState | null>(null);
  const [items, setItems] = useState<LibraryItem[]>([]), [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Route | null>(null);
  const [error,setError] = useState<string|null>(null);

  const reload = useCallback(async () => {
    const d = await api("/api/library").then((r) => r.json()).catch(() => null);
    if (Array.isArray(d?.items) && !d.error) { setItems(d.items); setError(null); }
    else setError("Не удалось обновить список. Проверьте соединение и обновите данные.");
    setLoading(false);
  }, []);

  useEffect(() => {
    (async () => {
      const key = new URLSearchParams(location.hash.slice(1)).get("key");
      if (key) {
        history.replaceState(null, "", location.pathname); // ключ не должен оставаться в адресе
        await api("/api/panel", { method: "POST", body: JSON.stringify({ key }) });
      }
      const r = await api("/api/community/access"), d = await r.json().catch(() => ({}));
      if (!r.ok || !d.admin) return setAccess(r.status >= 500 ? "failed" : "out");
      const s = await api("/api/community/state");
      if (!s.ok) return setAccess("failed");
      setState(await s.json());
      setAccess("ok");
      reload();
    })().catch(() => setAccess("failed"));
  }, [reload]);

  const ctx = useMemo(() => ({
    items, files: items, loading, reload, error, admin: true, community: { state }, push: setOpen, pop: () => setOpen(null),
  }) as unknown as AppCtx, [items, loading, reload, state, error]);

  const logout = async () => {
    const r = await api("/api/panel", { method: "DELETE" }).catch(() => null);
    if (r?.ok) { setAccess("out"); setItems([]); setOpen(null); setState(null); }
  };

  if (access !== "ok") {
    return (
      <div className="mn-office m-view mn-login">
        <main>
          <section className={m("panel stack")}>
            <div className="mn-brand"><Mark size={34} /><span>mntr <em>comm</em></span></div>
            {access === "loading" ? <p>Открываем…</p> : (
              <>
                <h1 style={{ fontSize: 26, fontWeight: 600 }}>Вход в админку</h1>
                {access === "out" ? <Login /> : <><p style={{ margin: "10px 0 20px", color: "var(--soft)" }}>Не получилось подключиться. Проверьте интернет и обновите страницу.</p><button className={m("main")} onClick={() => location.reload()}>Обновить</button></>}
              </>
            )}
          </section>
        </main>
      </div>
    );
  }

  return <Ctx.Provider value={ctx}>
    <Workspace member={open?.type === "admin" ? open.member : undefined}
      account={<><PasswordForm /><button className={m("link")} onClick={logout}>Выйти</button></>} />
  </Ctx.Provider>;
}
