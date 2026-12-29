"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { ANSWER, currentMonth, DEED_XP, GOAL_MAX, GOAL_TASKS, goalWeek, goalWeeks, humanDate, monthEnd, monthNo, MONTHS, OUTCOMES, REVIEW_FROM, reviewOpen, type GoalPlan, type Outcome } from "@/lib/community";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";

const EMPTY: GoalPlan = { measure: "", by: "", tasks: [] };

export function GoalBar({ plan }: { plan: GoalPlan }) {
  const done = plan.tasks.filter((t) => t.done).length, all = plan.tasks.length;
  return (
    <div className={m("goal")}>
      <span><span>Задачи</span><span>{done} из {all}</span></span>
      <i><i style={{ width: `${all ? (done / all) * 100 : 0}%` }} /></i>
    </div>
  );
}

// Задачи цели. only: показать одну неделю, one: одну задачу
export function GoalTasks({ only, one }: { only?: number; one?: number }) {
  const { community, setGoal } = useApp();
  const { today, goals, plans } = community.state;
  const [busy, setBusy] = useState(false);
  const month = currentMonth(today).id, plan = plans[month] || EMPTY;
  const toggle = async (i: number) => {
    setBusy(true);
    await setGoal(month, goals[month], { ...plan, tasks: plan.tasks.map((t, n) => (n === i ? { ...t, done: !t.done } : t)) });
    setBusy(false);
  };
  return plan.tasks.map((t, i) => (only === undefined || t.week === only) && (one === undefined || i === one) && (
    <button key={i} className={m("todo")} role="checkbox" aria-checked={t.done} disabled={busy} onClick={() => toggle(i)}>
      <i className={m(t.done ? "tick on" : "tick")}>{t.done && <Ico n="ok" size={16} />}</i><span>{t.text}</span>
    </button>
  ));
}

// Итог месяца: честный рассказ приносит баллы при любом исходе
function Review({ month, plan }: { month: string; plan: GoalPlan }) {
  const { community, saveReview } = useApp();
  const was = plan.review, open = reviewOpen(month, community.state.today);
  const [text, setText] = useState(was?.text || ""), [outcome, setOutcome] = useState<Outcome | null>(was?.outcome || null);
  const [edit, setEdit] = useState(!was), [busy, setBusy] = useState(false);
  if (!open && !was) return <section className={m("panel mine")}><span className={m("num")}>+{DEED_XP.review}</span><div><b>Итог месяца</b><small>Откроется {humanDate(`${month}-${REVIEW_FROM}`)}. Баллы за честный рассказ, даже если цель не достигнута</small></div></section>;
  if (was && !edit) {
    return (
      <section className={m("panel")}>
        <small>Итог месяца: {OUTCOMES.find((o) => o.key === was.outcome)?.label.toLowerCase()}</small>
        <p style={{ marginTop: 6, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{was.text}</p>
        {open && <button className={m("link")} onClick={() => setEdit(true)}>Изменить</button>}
      </section>
    );
  }
  const send = async () => { setBusy(true); if (outcome && (await saveReview(month, { text, outcome }))) setEdit(false); setBusy(false); };
  return (
    <section className={m("panel")}>
      <div className={m("bar")}><h2>Итог месяца</h2>{!was && <b style={{ fontWeight: 600 }}>+{DEED_XP.review} баллов</b>}</div>
      <small style={{ margin: "4px 0 12px" }}>Баллы за честный рассказ, даже если цель не достигнута</small>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} role="group" aria-label="Получилось?">
        {OUTCOMES.map((o) => <button key={o.key} className={m("pill")} aria-pressed={outcome === o.key} onClick={() => { haptic("select"); setOutcome(o.key); }}>{o.label}</button>)}
      </div>
      <label className={m("f")} style={{ marginTop: 14 }}>Что получилось, что нет и почему
        <textarea value={text} maxLength={ANSWER.max} rows={4} style={{ minHeight: 110 }} placeholder="Пара предложений своими словами" onChange={(e) => setText(e.target.value)} />
      </label>
      <button className={m("main")} style={{ marginTop: 12 }} disabled={busy || !outcome || text.trim().length < ANSWER.min} onClick={send}>{busy ? "Сохраняем…" : "Сохранить итог"}</button>
    </section>
  );
}

export function GoalView({ start, review }: { start?: number; review?: boolean }) {
  const { community, pop } = useApp();
  const { today, goals, plans } = community.state;
  const month = currentMonth(today).id, goal = goals[month] || "", plan = plans[month];
  const [step, setStep] = useState<number | null>(review ? null : start ?? (plan?.tasks.length ? null : goal ? 1 : 0));
  if (step !== null) return <GoalForm step={step} setStep={setStep} onDone={() => setStep(null)} />;
  const p = plan || EMPTY, now = goalWeek(month, today);
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      <section className={m("panel")}>
        <small>Цель на {MONTHS[monthNo(month) - 1].toLowerCase()}</small>
        <h1 style={{ fontSize: 25, lineHeight: 1.25, fontWeight: 600, overflowWrap: "anywhere" }}>{goal}</h1>
        {p.measure && <small style={{ marginTop: 8 }}>Достигнута, когда: {p.measure}</small>}
        {p.by && <small style={{ marginTop: 3 }}>Срок: {humanDate(p.by)}</small>}
        {p.tasks.length > 0 && <GoalBar plan={p} />}
      </section>
      {goal && (reviewOpen(month, today) || p.review) && <Review month={month} plan={p} />}
      {goalWeeks(month).map((w, i) => p.tasks.some((t) => t.week === i) && (
        <section key={w} className={m("panel")}>
          <h2>{i + 1} неделя</h2><small>{w}{i === now ? ", идёт сейчас" : ""}</small>
          <div style={{ marginTop: 8 }}><GoalTasks only={i} /></div>
        </section>
      ))}
      {goal && !reviewOpen(month, today) && !p.review && <Review month={month} plan={p} />}
      <button className={m("main")} onClick={() => setStep(p.tasks.length ? 2 : 1)}>{p.tasks.length ? "Изменить задачи" : "Разложить на задачи"}</button>
      <button className={m("link")} onClick={() => setStep(0)}>Изменить цель</button>
    </main>
  );
}

const STEPS = [
  ["Какой результат", "Представьте последний день месяца. Что у вас уже есть? Напишите одним предложением, как готовый факт."],
  ["Как поймёте, что получилось", "Число или событие, которое можно проверить. Если проверить нельзя, это ещё мечта, а не цель."],
  ["Разложите на задачи", "Идите от конца: что должно быть готово к четвёртой неделе, к третьей, ко второй и что начать сейчас. Одна задача это одно действие на час или два."],
] as const;

function GoalForm({ step, setStep, onDone }: { step: number; setStep: (n: number) => void; onDone: () => void }) {
  const { community, setGoal, pop } = useApp();
  const { today, goals, plans } = community.state;
  const month = currentMonth(today).id, end = monthEnd(month), from = today > `${month}-01` ? today : `${month}-01`;
  const [text, setText] = useState(goals[month] || "");
  const [plan, setPlan] = useState<GoalPlan>(() => { const p = plans[month] || EMPTY; return { ...p, by: p.by || end }; });
  const [fresh, setFresh] = useState<string[]>(["", "", "", ""]);
  const [busy, setBusy] = useState(false);
  const [title, hint] = STEPS[step];

  // Набранное, но не добавленное кнопкой тоже сохраняем
  const full = (): GoalPlan => ({ ...plan, tasks: [...plan.tasks, ...fresh.flatMap((t, week) => (t.trim() ? [{ text: t.trim(), week, done: false }] : []))].filter((t) => t.text.trim()) });
  const save = async (next: number | null) => {
    setBusy(true);
    const p = full();
    if (await setGoal(month, text, p)) { setPlan(p); setFresh(["", "", "", ""]); if (next === null) onDone(); else setStep(next); }
    setBusy(false);
  };
  const add = (week: number) => {
    if (!fresh[week].trim()) return;
    haptic("light");
    setPlan({ ...plan, tasks: [...plan.tasks, { text: fresh[week].trim(), week, done: false }] });
    setFresh(fresh.map((x, i) => (i === week ? "" : x)));
  };
  const room = plan.tasks.length < GOAL_TASKS.max;

  return (
    <main className={`${m("view")} read`}>
      <div className={m("steps")}><BackButton onClick={() => (step ? setStep(step - 1) : pop())} /><span>{STEPS.map((_, i) => <i key={i} className={i <= step ? m("on") : undefined} />)}</span>{step + 1} из {STEPS.length}</div>
      <section className={m("panel")}>
        <h1 style={{ fontSize: 24, lineHeight: 1.25, fontWeight: 600 }}>{title}</h1>
        <p style={{ marginTop: 8, fontSize: 15, color: "var(--soft)" }}>{hint}</p>
        {step === 0 && (
          <label className={m("f")} style={{ marginTop: 16 }}>Моя цель на {MONTHS[monthNo(month) - 1].toLowerCase()}
            <textarea value={text} maxLength={GOAL_MAX} style={{ minHeight: 84 }} placeholder="Запущен блог, в нём 8 постов" onChange={(e) => setText(e.target.value)} />
          </label>
        )}
        {step === 1 && (
          <div className={m("stack")}>
            <label className={m("f")}>Цель достигнута, когда<input value={plan.measure} maxLength={GOAL_MAX} placeholder="Вышло 8 постов, пришли 3 заявки" onChange={(e) => setPlan({ ...plan, measure: e.target.value })} /></label>
            <label className={m("f")}>К какому числу<input type="date" value={plan.by} min={from} max={end} onChange={(e) => setPlan({ ...plan, by: e.target.value })} /></label>
          </div>
        )}
      </section>
      {step === 2 && goalWeeks(month).map((w, week) => (
        <section key={w} className={m("panel")}>
          <h2>{week + 1} неделя</h2><small>{w}</small>
          <div className={m("stack")}>
            {plan.tasks.map((t, i) => t.week === week && (
              <div key={i} className={m("line")}>
                <input value={t.text} maxLength={GOAL_TASKS.length} aria-label="Задача" onChange={(e) => setPlan({ ...plan, tasks: plan.tasks.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)) })} />
                <button className={m("round")} aria-label="Убрать задачу" onClick={() => setPlan({ ...plan, tasks: plan.tasks.filter((_, n) => n !== i) })}><Ico n="no" size={18} /></button>
              </div>
            ))}
            {room && (
              <div className={m("line")}>
                <input value={fresh[week]} maxLength={GOAL_TASKS.length} placeholder="Новая задача" aria-label={`Новая задача, неделя ${week + 1}`} enterKeyHint="done" onChange={(e) => setFresh(fresh.map((x, i) => (i === week ? e.target.value : x)))} onKeyDown={(e) => { if (e.key === "Enter") add(week); }} />
                {fresh[week].trim() && <button className={m("round")} aria-label="Добавить задачу" onClick={() => add(week)}><Ico n="add" size={20} /></button>}
              </div>
            )}
          </div>
        </section>
      ))}
      <button className={m("main")} disabled={busy || !text.trim()} onClick={() => save(step === 2 ? null : step + 1)}>{busy ? "Сохраняем…" : step === 2 ? "Сохранить план" : "Дальше"}</button>
      <small style={{ textAlign: "center" }}>Цель и задачи видите вы и команда MNTR</small>
    </main>
  );
}
