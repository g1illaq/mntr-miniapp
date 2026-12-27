"use client";

import { useState } from "react";
import { openLink, haptic } from "@/lib/client";
import { CONTENT_MONTHS, currentMonth, humanDate, MONTHS } from "@/lib/community";
import { useEvents } from "@/lib/community-client";
import { useApp } from "./ctx";
import { CallCard } from "./Calls";
import { Ico, m, MonthPic } from "./dawn";

export function Calendar({ start }: { start?: string }) {
  const { community, items, push, openLesson } = useApp();
  const all = useEvents(items);
  const { today } = community.state;
  const [id, setId] = useState(() => {
    const wanted = start?.slice(0, 7);
    return CONTENT_MONTHS.some((x) => x.id === wanted) ? wanted! : currentMonth(today).id;
  });
  const [picked, setPicked] = useState<string | undefined>(start);

  const k = CONTENT_MONTHS.findIndex((x) => x.id === id), month = CONTENT_MONTHS[k];
  const [year, mo] = id.split("-").map(Number);
  const days = new Date(year, mo, 0).getDate(), pad = (new Date(year, mo - 1, 1).getDay() + 6) % 7;
  const events = all.filter((e) => e.date.startsWith(id));
  const day = picked?.startsWith(id) ? picked : events.find((e) => e.date >= today)?.date || events[0]?.date || `${id}-01`;
  const chosen = events.filter((e) => e.date === day);
  const calls = events.filter((e) => e.call && e.date >= today && !chosen.includes(e));
  // Урок из плана уже загрузили: из календаря он открывается сразу
  const openPlanned = ({ item, key }: { item: number; key: string }) => {
    const course = items.find((i) => i.id === item), lesson = course?.lessons.find((l) => l.key === key);
    if (course && lesson) openLesson(course, lesson);
  };
  const ahead = CONTENT_MONTHS.slice(k + 1, k + 5);

  return (
    <main className={m("view")}>
      <div className={m("bar")}>
        <h1 className={m("big")} style={{ fontSize: "min(34px, 7.4vw)" }}>{MONTHS[mo - 1]}<b>{month.theme || "Тема скоро"}</b></h1>
        <span style={{ display: "flex", gap: 8, flex: "none" }}>
          <button className={m("round")} disabled={k === 0} onClick={() => setId(CONTENT_MONTHS[k - 1].id)} aria-label="Предыдущий месяц"><Ico n="back" size={20} /></button>
          <button className={m("round")} disabled={k === CONTENT_MONTHS.length - 1} onClick={() => setId(CONTENT_MONTHS[k + 1].id)} aria-label="Следующий месяц"><Ico n="next" size={20} /></button>
        </span>
      </div>

      <section className={m("panel cal")}>
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((x) => <small key={x}>{x}</small>)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${id}-${String(i + 1).padStart(2, "0")}`, has = events.some((e) => e.date === d), call = events.some((e) => e.call && e.date === d);
          return (
            <button key={d} className={m(`${has ? "has" : ""} ${call ? "call" : ""} ${d === today ? "now" : ""}`)} aria-pressed={d === day}
              aria-label={`${humanDate(d)}${call ? ", общий созвон" : has ? ", есть событие" : ""}`} style={i ? undefined : { gridColumnStart: pad + 1 }}
              onClick={() => { haptic("select"); setPicked(d); }}>
              {i + 1}
            </button>
          );
        })}
        <p className={m("legend")}><span><i />Уроки и события</span><span><i className={m("call")} />Общий созвон</span></p>
      </section>

      {chosen.map((e) => e.call ? <CallCard key={e.id} call={e} open /> : (
        <section key={e.id} className={m("event")}>
          <span>{Number(day.slice(8))}</span>
          <div>
            <small className={m("kind")}>{[e.type, e.time].filter(Boolean).join(", ")}</small>
            <h2>{e.title}</h2>
            <small>{e.note}</small>
            {e.type === "Спринт" && <button onClick={() => push({ type: "sprint" })}>Подробнее о спринте</button>}
            {e.lesson && <button onClick={() => openPlanned(e.lesson!)}>Открыть урок</button>}
            {e.url && <button onClick={() => openLink(e.url)}>Открыть</button>}
          </div>
        </section>
      ))}
      {!chosen.length && (
        <section className={m("event")}>
          <span>{Number(day.slice(8))}</span>
          <div><h2>Событий нет</h2><small>{events.length ? "Дни с контентом обведены кружком" : "План месяца скоро появится"}</small></div>
        </section>
      )}

      {calls.length > 0 && (
        <>
          <h2 className={m("sub")}>{calls.length > 1 ? "Общие созвоны" : "Общий созвон"}</h2>
          {calls.map((e) => <CallCard key={e.id} call={e} />)}
        </>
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
