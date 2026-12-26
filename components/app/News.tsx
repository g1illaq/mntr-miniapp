"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { POST_NEWS, type NewsPost, type NewsState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { formatDate } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar, Ico, m } from "./dawn";
import { Prose } from "./Prose";
import { LoadFailed } from "./Rating";

type Act = (body: object, done?: () => void) => Promise<void>;
const Head = ({ n, i, note }: { n: NewsPost; i: number; note: string }) => (
  <><Avatar name={n.name} photo={n.photo} i={i} /><div><b>{n.name}{n.mine && " (вы)"}</b><small>{note}</small></div></>
);

// Предложенная новость: текст можно поправить перед публикацией
function Review({ n, i, busy, act }: { n: NewsPost; i: number; busy: boolean; act: Act }) {
  const [text, setText] = useState(n.text);
  return (
    <article className={m("panel tip")}>
      <header><Head n={n} i={i} note={`Предложили: ${formatDate(n.at)}`} /></header>
      <label className={m("f")}><textarea value={text} maxLength={POST_NEWS.max} rows={5} aria-label="Текст новости" onChange={(e) => setText(e.target.value)} /></label>
      <div className={m("two")} style={{ marginTop: 12 }}>
        <button className={m("main")} disabled={busy || text.trim().length < POST_NEWS.min} onClick={() => act({ action: "approve", id: n.id, text })}>Одобрить</button>
        <button className={m("pill")} style={{ minHeight: 54, borderRadius: 27 }} disabled={busy} onClick={() => act({ action: "decline", id: n.id })}>Отклонить</button>
      </div>
    </article>
  );
}

export function News({ panel = false }: { panel?: boolean }) {
  const Container = panel ? "section" : "main";
  const { community, editProfile } = useApp();
  const { data, failed, load, send } = useCommunityData<NewsState>("news");
  const [open, setOpen] = useState(false), [text, setText] = useState(""), [asked, setAsked] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [sent, setSent] = useState(false);
  const act: Act = async (body, done) => {
    setBusy(true); setError("");
    try { await send(body); haptic("success"); done?.(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const admin = !!data?.admin, list = data?.list || [];
  const review = admin ? list.filter((n) => n.status === "pending") : [], own = admin ? [] : list.filter((n) => n.status !== "published");
  const feed = list.filter((n) => n.status === "published");

  return (
    <Container className={panel ? "mn-news" : `${m("view")} read`}>
      {!panel && <h1 className={m("big")} style={{ fontSize: 36 }}>Новости<b>комьюнити</b></h1>}
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Загружаем…</p>)}
      {panel && !community.state.profile && <small>Чтобы публиковать новости, заполните анкету в миниаппе.</small>}
      {data && !open && (!panel || community.state.profile) && (
        <button className={m("main")} style={{ gap: 9 }} onClick={() => { if (!community.state.profile) return editProfile(); setSent(false); setOpen(true); }}>
          <Ico n="add" size={20} />{admin ? "Опубликовать новость" : "Предложить новость"}
        </button>
      )}
      {data && open && (
        <section className={m("panel")}>
          <label className={m("f")}>{admin ? "Новая новость" : "Ваша новость"}
            <textarea autoFocus value={text} maxLength={POST_NEWS.max} rows={5} placeholder="Что произошло, когда и где. Можно добавить ссылку" onChange={(e) => setText(e.target.value)} />
          </label>
          <button className={m("main")} style={{ marginTop: 12 }} disabled={busy || text.trim().length < POST_NEWS.min} onClick={() => act({ action: "add", text }, () => { setText(""); setOpen(false); setSent(!admin); })}>{busy ? "Отправляем…" : admin ? "Опубликовать" : "Отправить на проверку"}</button>
          <button className={m("link")} style={{ marginBottom: -8 }} onClick={() => setOpen(false)}>Отмена</button>
          {!admin && <small style={{ marginTop: 6 }}>Сначала новость увидит команда. После одобрения она появится в ленте с вашим именем.</small>}
        </section>
      )}
      {error && <small className={m("err")} role="alert">{error}</small>}
      {sent && <section className={m("panel")} role="status"><h2>Новость отправлена</h2><small>Появится в ленте, когда команда её одобрит</small></section>}

      {review.length > 0 && <h2 className={m("sub")}>Ждут решения: {review.length}</h2>}
      {review.map((n, i) => <Review key={n.id} n={n} i={i} busy={busy} act={act} />)}

      {own.map((n) => (
        <article key={n.id} className={m("panel tip")}>
          <header>
            <div><b>{n.status === "pending" ? "На проверке" : "Не вошла в ленту"}</b><small>Видите вы и команда, {formatDate(n.at)}</small></div>
            <button disabled={busy} aria-label="Удалить мою новость" onClick={() => act({ action: "delete", id: n.id })}><Ico n="no" size={18} /></button>
          </header>
          <Prose text={n.text} />
        </article>
      ))}

      {review.length > 0 && feed.length > 0 && <h2 className={m("sub")}>В ленте</h2>}
      {data && !feed.length && <section className={m("panel")}><h2>Новостей пока нет</h2><small>{admin ? "Опубликуйте первую" : "Предложите первую"}</small></section>}
      {feed.map((n, i) => (
        <article key={n.id} className={m("panel tip")}>
          <header>
            <Head n={n} i={i} note={formatDate(n.at)} />
            {(admin || n.mine) && asked !== n.id && <button disabled={busy} aria-label="Удалить новость" onClick={() => setAsked(n.id)}><Ico n="no" size={18} /></button>}
          </header>
          <Prose text={n.text} />
          {asked === n.id && (
            <div className={m("row")} style={{ marginTop: 10 }}>
              <button className={m("pill")} disabled={busy} onClick={() => act({ action: "delete", id: n.id }, () => setAsked(0))}>Удалить</button>
              <button className={m("pill")} onClick={() => setAsked(0)}>Оставить</button>
            </div>
          )}
        </article>
      ))}
    </Container>
  );
}
