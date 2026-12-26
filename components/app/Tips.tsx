"use client";

import { useState } from "react";
import { haptic, openLink } from "@/lib/client";
import { TIP, type ChatLinks, type TipsState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { formatDate } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar, BackButton, Ico, m } from "./dawn";
import { Prose } from "./Prose";
import { LoadFailed } from "./Rating";

export function DiscussButton() {
  const { data } = useCommunityData<ChatLinks>("chats");
  const url = data?.discuss || data?.general;
  if (!url) return null;
  return <button className={m("pill")} style={{ width: "100%", gap: 8 }} onClick={() => openLink(url)}><Ico n="chat" size={20} />Обсудить в чате</button>;
}

// «Польза из чата»: каждый участник делится находкой, видят все
export function TipsView() {
  const { pop, community, editProfile } = useApp();
  const { data, failed, load, send } = useCommunityData<TipsState>("tips");
  const [text, setText] = useState(""), [asked, setAsked] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const act = async (body: object, done?: () => void) => {
    setBusy(true); setError("");
    try { await send(body); haptic("success"); done?.(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} label="Назад к материалам" />
      <h1 className={m("big")} style={{ fontSize: 34 }}>Польза<b>из чата</b></h1>
      {community.state.profile ? (
        <section className={m("panel")}>
          <label className={m("f")}>Поделитесь полезным
            <textarea value={text} maxLength={TIP.max} rows={3} style={{ minHeight: 96 }} placeholder="Мысль, совет, книга или ссылка" onChange={(e) => setText(e.target.value)} />
          </label>
          <button className={m("main")} style={{ marginTop: 12 }} disabled={busy || text.trim().length < TIP.min} onClick={() => act({ action: "add", text }, () => setText(""))}>{busy ? "Сохраняем…" : "Добавить"}</button>
          <small style={{ marginTop: 10 }}>Запись увидят все участники, рядом будет ваше имя</small>
        </section>
      ) : (
        <section className={m("panel")}><h2>Чтобы добавить своё, заполните анкету</h2><button className={m("main")} style={{ marginTop: 12 }} onClick={editProfile}>Заполнить анкету</button></section>
      )}
      {error && <small className={m("err")} role="alert">{error}</small>}
      <DiscussButton />
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Загружаем…</p>)}
      {data?.length === 0 && <section className={m("panel")}><h2>Здесь пока пусто</h2><small>Добавьте первую запись</small></section>}
      {data?.map((t, i) => (
        <article key={t.id} className={m("panel tip")}>
          <header>
            <Avatar name={t.name} photo={t.photo} i={i} />
            <div><b>{t.name}{t.mine && " (вы)"}</b><small>{formatDate(t.at)}</small></div>
            {t.can && asked !== t.id && <button disabled={busy} onClick={() => setAsked(t.id)} aria-label="Удалить запись"><Ico n="no" size={18} /></button>}
          </header>
          <Prose text={t.text} />
          {asked === t.id && (
            <div className={m("row")} style={{ marginTop: 10 }}>
              <button className={m("pill")} disabled={busy} onClick={() => act({ action: "delete", id: t.id }, () => setAsked(0))}>Удалить</button>
              <button className={m("pill")} onClick={() => setAsked(0)}>Оставить</button>
            </div>
          )}
        </article>
      ))}
    </main>
  );
}
