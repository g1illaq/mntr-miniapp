"use client";

import { useState } from "react";
import { plural } from "@/lib/gamification";
import { toPass } from "@/lib/lesson-parts";
import { useEvents } from "@/lib/community-client";
import { currentMonth, doneIn, GOAL_CALL, GOAL_MAX, GOAL_PRACTICE, goalWeek, humanDate, monthNo, MONTHS, opensOn } from "@/lib/community";
import { useApp } from "./ctx";
import { GoalBar, GoalTasks } from "./Goal";
import { SprintRow } from "./Sprint";
import { Ico, m } from "./dawn";

// Практика недели одной строкой. Отметили: строка остаётся с галочкой, повторное нажатие снимает отметку
function PracticeRow() {
  const { community, markPractice } = useApp();
  const { today, done } = community.state;
  const [just, setJust] = useState<number | null>(null);
  const month = currentMonth(today), closed = doneIn(done, month);
  // Про цель здесь не напоминаем: её просит карточка выше, а записанная цель отмечает практику сама
  const next = month.practices.findIndex((p, i) => p !== GOAL_PRACTICE && !closed.includes(i) && opensOn(month.id, i) <= today);
  const week = just ?? next;
  if (week < 0) return null;
  const on = closed.includes(week);
  return (
    <button className={m("item")} role="checkbox" aria-checked={on} onClick={() => { setJust(week); markPractice(month.id, week, !on); }}>
      <span><small>Практика недели {week + 1}</small><b>{month.practices[week]}</b></span>
      <i className={m(on ? "tick on" : "tick")}>{on && <Ico n="ok" size={16} />}</i>
    </button>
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
    // Здесь только следующий шаг, весь список открывается нажатием на карточку
    const week = goalWeek(month.id, today), next = plan?.tasks.findIndex((t) => t.week === week && !t.done) ?? -1;
    return (
      <section className={m("panel goal-card")}>
        <button style={{ width: "100%" }} onClick={() => push({ type: "goal" })}>
          <small>{title}</small>
          <h2>{goal}</h2>
          {plan && plan.tasks.length > 0 && <GoalBar plan={plan} />}
        </button>
        {next >= 0 && <div style={{ marginBottom: -8 }}><GoalTasks one={next} /></div>}
        {!plan?.tasks.length && <button className={m("main")} style={{ marginTop: 14 }} onClick={() => push({ type: "goal" })}>Разложить на задачи</button>}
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

// Урок, на котором остановились, а у новичка вход в темы
function LessonRow() {
  const { items, progress, openLesson, setTab } = useApp();
  if (!items.length) return null;
  const last = items.flatMap((item) => toPass(item.lessons).map((lesson) => ({ item, lesson, s: progress.lessons[lesson.key] })))
    .filter((x) => x.s?.status === "started" && x.item.kind !== "promo" && (x.lesson.playable || x.lesson.kind === "text"))
    .sort((a, b) => b.s.startedAt.localeCompare(a.s.startedAt))[0];
  return (
    <button className={m("item")} onClick={() => (last ? openLesson(last.item, last.lesson) : setTab("materials"))}>
      <span><small>{last ? "Продолжить урок" : "Уроки"}</small><b>{last ? last.lesson.title : "Выбрать урок"}</b></span><Ico n="next" size={20} />
    </button>
  );
}

export function Home() {
  const { community, items, openCalendar, push } = useApp();
  const { today } = community.state;
  const month = currentMonth(today);
  const next = useEvents(items).find((e) => e.date >= today);

  return (
    <main className={m("view home")}>
      <div className={m("bar")}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Мы можем больше</span>
        <button className={m("pill")} onClick={() => push({ type: "about" })} aria-label="FAQ: как устроено комьюнити">FAQ</button>
      </div>
      <h1 className={m("big")} style={{ fontSize: 38 }}>{MONTHS[monthNo(month.id) - 1]}<b>{month.theme || "Тема скоро"}</b></h1>
      <div className={m("grow")} />
      <GoalCard />
      <div className={m("chats")}>
        <button onClick={() => push({ type: "chats" })}>
          <Ico n="chat" size={24} /><span><b>Чаты комьюнити</b><small>Общий и женский чат</small></span><i>Открыть</i>
        </button>
      </div>
      <section className={m("panel today")}>
        <LessonRow />
        <SprintRow home />
        <PracticeRow />
        {next && (
          <button className={m("item")} onClick={() => openCalendar(next.date)}>
            <span><small>{[humanDate(next.date), next.time, next.type.toLowerCase()].filter(Boolean).join(", ")}</small><b>{next.title}</b></span><Ico n="next" size={20} />
          </button>
        )}
      </section>
    </main>
  );
}
