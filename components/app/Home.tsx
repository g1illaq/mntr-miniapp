"use client";

import { CONTENT_EVENTS, currentMonth, doneIn, humanDate, monthNo, MONTHS, MONTHS_OF, opensOn } from "@/lib/community";
import { useApp } from "./ctx";
import { SprintCard } from "./Sprint";
import { Avatar, Gauge, Ico, m } from "./dawn";

function PracticeCard() {
  const { community, markPractice } = useApp();
  const { today, done } = community.state;
  const month = currentMonth(today), closed = doneIn(done, month), all = month.practices.length;
  if (!all) {
    return <section className={m("panel")}><h2>Практики месяца скоро появятся</h2><small>Загляните сюда позже</small></section>;
  }
  const week = month.practices.findIndex((_, i) => !closed.includes(i));
  const finished = week < 0;
  const open = !finished && opensOn(month.id, week) <= today;
  const label = finished ? "Все практики закрыты" : open ? `Практика недели ${week + 1}` : `Откроется ${humanDate(opensOn(month.id, week))}`;
  return (
    <section className={m("panel")}>
      <div className={m("task")}>
        <div>
          <small>{label}</small>
          <h2>{finished ? `${MONTHS[monthNo(month.id) - 1]} пройден` : month.practices[week]}</h2>
        </div>
        <Gauge done={closed.length} all={all} />
      </div>
      {!finished && (
        <button className={m(open ? "main check" : "main")} disabled={!open} onClick={() => markPractice(month.id, week, true)}>
          {open ? <><span>Сделано</span><i><Ico n="ok" size={18} /></i></> : "Пока закрыта"}
        </button>
      )}
      {closed.length > 0 && (
        <button className={m("link")} onClick={() => markPractice(month.id, Math.max(...closed), false)}>Отменить последнюю отметку</button>
      )}
    </section>
  );
}

export function Home() {
  const { user, community, setTab, openCalendar } = useApp();
  const { today, profile } = community.state;
  const month = currentMonth(today);
  const next = CONTENT_EVENTS.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const some = (community.people || []).slice(0, 3);
  const name = profile?.name.split(" ")[0] || user.firstName;

  return (
    <main className={m("view")}>
      <div className={m("bar")}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Ассаляму алейкум{name && `, ${name}`}</span>
        <button className={m("pill")} onClick={() => setTab("me")}>Мой год</button>
      </div>
      <h1 className={m("big")} style={{ fontSize: 42 }}>{MONTHS[monthNo(month.id) - 1]}<b>{month.theme || "Тема скоро"}</b></h1>
      <div className={m("grow")} />
      <SprintCard />
      <PracticeCard />
      <div className={m("two")}>
        <button className={m("tile blue")} onClick={() => openCalendar(next?.date)}>
          {next ? (
            <>
              <span className={m("num")}>{Number(next.date.slice(8))}<em>{MONTHS_OF[monthNo(next.date) - 1]}</em></span>
              <span><b>{next.title}</b><small>{[next.type, next.time].filter(Boolean).join(", ")}</small></span>
            </>
          ) : (
            <><span className={m("num")}>0</span><span><b>Событий пока нет</b><small>Календарь</small></span></>
          )}
        </button>
        <button className={m("tile")} onClick={() => setTab("people")}>
          <span className={m("orbs")}>
            {some.length ? some.map((p, i) => <Avatar key={p.id} name={p.name} photo={p.photo} i={i} />) : [0, 1, 2].map((i) => <Avatar key={i} name="" i={i} />)}
          </span>
          <span><b>Кто поможет</b><small>Наши компетенции</small></span>
        </button>
      </div>
    </main>
  );
}
