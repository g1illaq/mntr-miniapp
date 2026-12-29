"use client";

import { useState } from "react";
import { courseProgress, plural } from "@/lib/gamification";
import { toPass } from "@/lib/lesson-parts";
import { useEvents } from "@/lib/community-client";
import { currentMonth, doneIn, GOAL_CALL, GOAL_MAX, GOAL_PRACTICE, goalWeek, humanDate, monthNo, MONTHS, MONTHS_OF, opensOn } from "@/lib/community";
import { useApp } from "./ctx";
import { GoalBar, GoalTasks } from "./Goal";
import { SprintCard } from "./Sprint";
import { Avatar, Gauge, Ico, m } from "./dawn";

function PracticeCard() {
  const { community, markPractice, push } = useApp();
  const { today, done, goals } = community.state;
  const month = currentMonth(today), closed = doneIn(done, month), all = month.practices.length;
  if (!all) {
    return <section className={m("panel")}><h2>Практики месяца скоро появятся</h2><small>Загляните сюда позже</small></section>;
  }
  const week = month.practices.findIndex((_, i) => !closed.includes(i));
  const finished = week < 0;
  const open = !finished && opensOn(month.id, week) <= today;
  const needGoal = open && month.practices[week] === GOAL_PRACTICE && !goals[month.id]; // без цели отмечать нечего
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
      {needGoal ? (
        <button className={m("main")} onClick={() => push({ type: "goal", step: 0 })}>Записать цель</button>
      ) : !finished && (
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

function GoalCard() {
  const { community, setGoal, push } = useApp();
  const { today, goals, plans, profile } = community.state;
  const month = currentMonth(today), goal = goals[month.id] || "", plan = plans[month.id];
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  if (!profile) return null;
  const title = `Моя цель на ${MONTHS[monthNo(month.id) - 1].toLowerCase()}`;
  const save = async () => {
    setBusy(true);
    if (await setGoal(month.id, text)) push({ type: "goal", step: 1 }); // записали цель, сразу раскладываем
    setBusy(false);
  };
  if (goal) {
    const week = goalWeek(month.id, today), some = plan?.tasks.some((t) => t.week === week);
    return (
      <section className={m("panel goal-card")}>
        <button style={{ width: "100%" }} onClick={() => push({ type: "goal" })}>
          <small>{title}</small>
          <h2>{goal}</h2>
          {plan && plan.tasks.length > 0 && <GoalBar plan={plan} />}
        </button>
        {some && <div style={{ marginTop: 8 }}><small>Задачи этой недели</small><GoalTasks only={week} /></div>}
        <button className={m(plan?.tasks.length ? "link" : "main")} style={{ marginTop: plan?.tasks.length ? 4 : 14, marginBottom: plan?.tasks.length ? -8 : 0 }} onClick={() => push({ type: "goal" })}>{plan?.tasks.length ? "Весь план" : "Разложить на задачи"}</button>
      </section>
    );
  }
  if (today >= GOAL_CALL.from && today <= GOAL_CALL.until) {
    const left = Math.round((Date.parse(GOAL_CALL.until) - Date.parse(today)) / 86400000);
    return (
      <section className={m("aim")}>
        <span className={m("num")}>{left || "!"}</span>
        <div>
          <small>{left ? `${plural(left, "день остался", "дня осталось", "дней осталось")}, до ${humanDate(GOAL_CALL.until)}` : "Сегодня последний день"}</small>
          <h2>Поставьте цель на {MONTHS[monthNo(month.id) - 1].toLowerCase()}</h2>
        </div>
        <button onClick={() => push({ type: "goal", step: 0 })}>Поставить цель</button>
      </section>
    );
  }
  return (
    <section className={m("panel")}>
      <label className={m("f")}>{title}
        <input value={text} maxLength={GOAL_MAX} placeholder="К чему придёте к концу месяца" onChange={(e) => setText(e.target.value)} />
      </label>
      {text.trim() && <button className={m("main")} style={{ marginTop: 12 }} disabled={busy} onClick={save}>{busy ? "Сохраняем…" : "Записать и разложить на задачи"}</button>}
    </section>
  );
}

// Коротко о пройденном и вход туда, где остановились
function Summary() {
  const { items, acts, stats, progress, push, openLesson } = useApp();
  if (!items.length) return null;
  const courses = items.filter((i) => i.kind !== "promo" && i.lessons.length > 1);
  const finished = courses.filter((i) => courseProgress(i, progress).complete).length;
  const last = items.flatMap((item) => toPass(item.lessons).map((lesson) => ({ item, lesson, s: progress.lessons[lesson.key] })))
    .filter((x) => x.s?.status === "started" && x.item.kind !== "promo" && (x.lesson.playable || x.lesson.kind === "text"))
    .sort((a, b) => b.s.startedAt.localeCompare(a.s.startedAt))[0];
  const cells: [number, string][] = [
    [acts.length, plural(acts.length, "материал пройден", "материала пройдено", "материалов пройдено")],
    [finished, `${plural(finished, "курс", "курса", "курсов")} из ${courses.length}`],
    [stats.xp, plural(stats.xp, "балл", "балла", "баллов")],
  ];
  return (
    <section className={m("panel")} style={{ paddingBottom: 8 }}>
      <button className={m("stats")} onClick={() => push({ type: "path" })} aria-label="Мой прогресс">
        {cells.map(([n, t]) => <span key={t}><b>{n}</b><small>{t}</small></span>)}
      </button>
      <button className={m("item")} onClick={() => (last ? openLesson(last.item, last.lesson) : push({ type: "library" }))}>
        <span><small>{last ? "Продолжить" : "Начать"}</small><b className="clamp-2">{last ? last.lesson.title : "Выбрать первый урок"}</b></span><Ico n="next" size={20} />
      </button>
    </section>
  );
}

export function Home() {
  const { community, items, setTab, openCalendar, push } = useApp();
  const { today } = community.state;
  const month = currentMonth(today);
  const next = useEvents(items).find((e) => e.date >= today);
  const some = (community.people || []).slice(0, 3);

  return (
    <main className={m("view")}>
      <div className={m("bar")}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Мы можем больше</span>
        <button className={m("pill")} onClick={() => push({ type: "about" })} aria-label="FAQ: как устроено комьюнити">FAQ</button>
      </div>
      <h1 className={m("big")} style={{ fontSize: 42 }}>{MONTHS[monthNo(month.id) - 1]}<b>{month.theme || "Тема скоро"}</b></h1>
      <div className={m("grow")} />
      <GoalCard />
      <Summary />
      <SprintCard />
      <PracticeCard />
      <div className={m("two")}>
        <button className={m("tile blue")} onClick={() => openCalendar(next?.date)}>
          {next ? (
            <>
              <span className={m("num")}>{Number(next.date.slice(8))}<em>{MONTHS_OF[monthNo(next.date) - 1]}</em></span>
              <span><b className="clamp-3">{next.title}</b><small>{[next.type, next.time].filter(Boolean).join(", ")}</small></span>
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
