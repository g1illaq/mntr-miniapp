"use client";

import { useState } from "react";
import { openLink, haptic } from "@/lib/client";
import { CONTENT_EVENTS, CONTENT_MONTHS, currentMonth, humanDate, MONTHS } from "@/lib/community";
import { useApp } from "./ctx";
import { Ico, m, MonthPic } from "./dawn";

export function Calendar({ start }: { start?: string }) {
  const { today } = useApp().community.state;
  const [id, setId] = useState(() => {
    const wanted = start?.slice(0, 7);
    return CONTENT_MONTHS.some((x) => x.id === wanted) ? wanted! : currentMonth(today).id;
  });
  const [picked, setPicked] = useState<string | undefined>(start);

  const k = CONTENT_MONTHS.findIndex((x) => x.id === id), month = CONTENT_MONTHS[k];
  const [year, mo] = id.split("-").map(Number);
  const days = new Date(year, mo, 0).getDate(), pad = (new Date(year, mo - 1, 1).getDay() + 6) % 7;
  const events = CONTENT_EVENTS.filter((e) => e.date.startsWith(id)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const day = picked?.startsWith(id) ? picked : events.find((e) => e.date >= today)?.date || events[0]?.date || `${id}-01`;
  const chosen = events.filter((e) => e.date === day);
  const ahead = CONTENT_MONTHS.slice(k + 1, k + 5);

  return (
    <main className={m("view")}>
      <div className={m("bar")}>
        <h1 className={m("big")} style={{ fontSize: 34 }}>{MONTHS[mo - 1]}<b>{month.theme || "Тема скоро"}</b></h1>
        <span style={{ display: "flex", gap: 8 }}>
          <button className={m("round")} disabled={k === 0} onClick={() => setId(CONTENT_MONTHS[k - 1].id)} aria-label="Предыдущий месяц"><Ico n="back" size={20} /></button>
          <button className={m("round")} disabled={k === CONTENT_MONTHS.length - 1} onClick={() => setId(CONTENT_MONTHS[k + 1].id)} aria-label="Следующий месяц"><Ico n="next" size={20} /></button>
        </span>
      </div>

      <section className={m("panel cal")}>
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((x) => <small key={x}>{x}</small>)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${id}-${String(i + 1).padStart(2, "0")}`, has = events.some((e) => e.date === d);
          return (
            <button key={d} className={m(`${has ? "has" : ""} ${d === today ? "now" : ""}`)} aria-pressed={d === day}
              aria-label={`${humanDate(d)}${has ? ", есть событие" : ""}`} style={i ? undefined : { gridColumnStart: pad + 1 }}
              onClick={() => { haptic("select"); setPicked(d); }}>
              {i + 1}
            </button>
          );
        })}
      </section>

      {chosen.map((e) => (
        <section key={e.title} className={m("event")}>
          <span>{Number(day.slice(8))}</span>
          <div>
            <small className={m("kind")}>{[e.type, e.time].filter(Boolean).join(", ")}</small>
            <h2>{e.title}</h2>
            <small>{e.note}</small>
            {e.url && <button onClick={() => openLink(e.url)}>Открыть</button>}
          </div>
        </section>
      ))}
      {!chosen.length && (
        <section className={m("event")}>
          <span>{Number(day.slice(8))}</span>
          <div><h2>Событий нет</h2><small>{events.length ? "Дни с событиями отмечены точкой" : "План месяца скоро появится"}</small></div>
        </section>
      )}

      {ahead.length > 0 && (
        <>
          <h2 className={m("sub")}>Темы впереди</h2>
          <div className={m("row")}>{ahead.map((x) => <MonthPic key={x.id} month={x} look="shut" note={x.theme || "Тема скоро"} />)}</div>
        </>
      )}
    </main>
  );
}
