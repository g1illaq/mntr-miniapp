"use client";

import { useState } from "react";
import { haptic, openLink } from "@/lib/client";
import { humanDate, QUESTION, type CommunityEvent, type QuestionsState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { useApp } from "./ctx";
import { Ico, m } from "./dawn";

// Общий созвон: дата и окно, где каждый оставляет вопрос заранее
export function CallCard({ call, open = false }: { call: CommunityEvent; open?: boolean }) {
  const { today } = useApp().community.state;
  const { data, send } = useCommunityData<QuestionsState>("questions");
  const [ask, setAsk] = useState(open), [text, setText] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const list = (data?.list || []).filter((q) => q.date === call.date);
  const mine = list.filter((q) => q.mine).length, coming = call.date >= today;

  const act = async (body: object, done?: () => void) => {
    setBusy(true); setError("");
    try { await send(body); haptic("success"); done?.(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  return (
    <section className={m("panel call-card")}>
      <div className={m("call-head")}>
        <span>{Number(call.date.slice(8))}</span>
        <div>
          <small>{call.type}, {[humanDate(call.date), call.time].filter(Boolean).join(", ")}</small>
          <h2>{call.title}</h2>
          <small>{call.note}</small>
        </div>
      </div>
      {call.url && <button className={m("main")} onClick={() => openLink(call.url)}>Подключиться</button>}
      {list.length > 0 && (
        <ul className={m("questions")}>
          {list.map((q) => (
            <li key={q.id}>
              <span>{data?.team && <small>{q.name}{q.mine && " (вы)"}</small>}{q.text}</span>
              {q.mine && coming && <button disabled={busy} onClick={() => act({ action: "delete", id: q.id })} aria-label="Удалить вопрос"><Ico n="no" size={18} /></button>}
            </li>
          ))}
        </ul>
      )}
      {coming && mine < QUESTION.each && (ask ? (
        <div className={m("stack")}>
          <label className={m("f")}>Ваш вопрос к созвону
            <textarea value={text} maxLength={QUESTION.max} rows={2} style={{ minHeight: 76 }} placeholder="Что хотите разобрать вместе" onChange={(e) => setText(e.target.value)} />
          </label>
          <button className={m("main")} disabled={busy || text.trim().length < QUESTION.min} onClick={() => act({ action: "ask", date: call.date, text }, () => setText(""))}>{busy ? "Отправляем…" : "Оставить вопрос"}</button>
        </div>
      ) : <button className={m("pill")} style={{ marginTop: 14, width: "100%" }} onClick={() => setAsk(true)}>{mine ? "Задать ещё вопрос" : "Задать вопрос"}</button>)}
      {error && <small className={m("err")} role="alert" style={{ marginTop: 8 }}>{error}</small>}
      {coming && <small style={{ marginTop: 10 }}>{data?.team ? "Вы видите вопросы всех участников" : "Ваш вопрос видит только команда MNTR"}</small>}
    </section>
  );
}
