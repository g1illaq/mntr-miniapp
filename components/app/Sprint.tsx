"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { humanDate, JOIN_DAYS, OUTCOMES, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, SPRINT_GIFT, SPRINT_TEXT, SPRINT_XP, STREAK_DAYS, type Outcome, type SprintState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { plural, points } from "@/lib/gamification";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { LoadFailed, Places } from "./Rating";

type Live = Extract<SprintState, { day: string }>;
const DAY = 86400000;
const nextDay = (start: string, i: number) => new Date(Date.parse(start) + i * DAY).toISOString().slice(0, 10);
const dayNo = (s: Live) => Math.round((Date.parse(s.day) - Date.parse(s.sprint.start)) / DAY) + 1;

// Что сделать прямо сейчас
function step(s: Live): string {
  if (!s.goal) return s.canJoin ? `Запишите план на ${s.sprint.length} ${plural(s.sprint.length, "день", "дня", "дней")}` : s.day < s.joinFrom ? `Запись откроется ${humanDate(s.joinFrom)}` : s.running ? "Запись закрыта" : "Спринт завершён";
  if (s.canFinish && !s.goal.outcome && s.day > s.sprint.end) return "Подведите итог трёх недель";
  if (s.day < s.sprint.start) return `Вы записаны. Старт ${humanDate(s.sprint.start)}`;
  if (!s.running) return "Спринт завершён";
  const today = s.days.find((d) => d.day === s.day);
  if (!today?.plan) return s.planInTime ? `План на день до ${today?.day === s.days[0]?.day ? REPORT_UNTIL_HOUR : PLAN_UNTIL_HOUR}:00` : s.planOpen ? "План на день ещё можно прислать" : "Новый день начнётся в полночь";
  if (today.report) return s.streak ? `День закрыт, подряд: ${s.streak}` : "День закрыт";
  return s.reportOpen ? `Отчёт до ${REPORT_UNTIL_HOUR}:00` : s.planOpen ? `План есть. Отчёт с ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00` : "Отчёт за сегодня пропущен";
}

export function SprintCard() {
  const { push } = useApp();
  const { data } = useCommunityData<SprintState>("sprint");
  if (!data?.sprint || !(data.canJoin || data.running || (data.canFinish && data.goal))) return null;
  return (
    <button className={m("panel")} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px" }} onClick={() => push({ type: "sprint" })}>
      <span style={{ flex: 1 }}>
        <small>{data.sprint.title}{data.running && `, день ${dayNo(data)} из ${data.sprint.length}`}</small>
        <b style={{ fontWeight: 600, display: "block", marginTop: 2 }}>{step(data)}</b>
      </span>
      <Ico n="next" size={20} />
    </button>
  );
}

function Entry({ label, hint, button, start = "", pick, ready = true, onSend }: { label: string; hint: string; button: string; start?: string; pick?: Outcome | null; ready?: boolean; onSend: (text: string, outcome: Outcome | null) => Promise<void> }) {
  const [text, setText] = useState(start), [outcome, setOutcome] = useState<Outcome | null>(pick ?? null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const send = async () => {
    setBusy(true); setError("");
    try { await onSend(text, outcome); haptic("success"); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
      <label className={m("f")}>{label}<textarea value={text} maxLength={SPRINT_TEXT.max} placeholder={hint} onChange={(e) => setText(e.target.value)} /></label>
      {pick !== undefined && <Choice value={outcome} onPick={setOutcome} />}
      {error && <small className={m("err")} role="alert">{error}</small>}
      <button className={m("main")} disabled={busy || !ready || text.trim().length < SPRINT_TEXT.min || (pick !== undefined && !outcome)} onClick={send}>{busy ? "Сохраняем…" : button}</button>
    </div>
  );
}
function Choice({ value, onPick }: { value: Outcome | null; onPick: (o: Outcome) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} role="group" aria-label="Результат">
      {OUTCOMES.map((o) => <button key={o.key} className={m("pill")} aria-pressed={value === o.key} onClick={() => { haptic("select"); onPick(o.key); }}>{o.label}</button>)}
    </div>
  );
}

const days = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
function GoalForm({ s, button, onSend }: { s: Live; button: string; onSend: (goal: string, plan: string) => Promise<void> }) {
  const [plan, setPlan] = useState(s.goal?.plan || "");
  return (
    <>
      <label className={m("f")} style={{ marginTop: 14 }}>План на {days(s.sprint.length)}
        <textarea value={plan} maxLength={SPRINT_TEXT.max} placeholder={"Неделя 1: …\nНеделя 2: …\nНеделя 3: …"} onChange={(e) => setPlan(e.target.value)} />
      </label>
      <Entry label="Главная цель" hint="Одна цель, которую можно проверить" start={s.goal?.text} button={button} ready={plan.trim().length >= SPRINT_TEXT.min} onSend={(t) => onSend(t, plan)} />
    </>
  );
}

export function SprintView() {
  const { pop } = useApp();
  const { data, failed, load, send } = useCommunityData<SprintState>("sprint");
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Загружаем спринт…</p>)}
      {data && !data.sprint && <section className={m("panel")}><h2>Спринтов пока нет</h2></section>}
      {data?.sprint && <Body key={data.day} s={data} send={send} />}
    </main>
  );
}

function Body({ s, send }: { s: Live; send: (b: unknown) => Promise<void> }) {
  const [edit, setEdit] = useState<"goal" | "plan" | "report" | null>(null);
  const [error, setError] = useState("");
  const act = async (action: string, text = "", outcome: Outcome | null = null, plan = "") => {
    await send({ action, sprint: s.sprint.id, day: s.day, text, outcome, plan });
    setEdit(null);
  };
  const today = s.days.find((d) => d.day === s.day);
  const own = s.list.find((r) => r.mine), left = STREAK_DAYS - (s.streak % STREAK_DAYS), first = !!today && today.day === s.days[0].day, label = (o: Outcome | null) => OUTCOMES.find((x) => x.key === o)?.label;

  return (
    <>
      <h1 className={m("big")} style={{ fontSize: 36 }}>{s.sprint.title}<b>{s.sprint.length} {plural(s.sprint.length, "день", "дня", "дней")}</b></h1>
      <p style={{ color: "var(--soft)" }}>{humanDate(s.sprint.start)} – {humanDate(s.sprint.end)}{s.running && `, сегодня день ${dayNo(s)}`}{s.sprint.team && ". Видит только команда"}</p>

      {!s.goal && (
        <section className={m("panel")}>
          <h2>{s.canJoin ? `Цель и план на ${days(s.sprint.length)}` : step(s)}</h2>
          {s.canJoin ? (
            <>
              <small style={{ marginTop: 4 }}>Поправить можно до конца первого дня. Видите это только вы</small>
              <GoalForm s={s} button="Участвовать" onSend={(t, p) => act("join", t, null, p)} />
            </>
          ) : s.day < s.sprint.start && <small style={{ marginTop: 4 }}>Каждый день план до {PLAN_UNTIL_HOUR}:00 и отчёт до {REPORT_UNTIL_HOUR}:00, и так {days(s.sprint.length)}</small>}
        </section>
      )}

      {s.goal && (
        <section className={m("panel")}>
          {edit === "goal" ? <GoalForm s={s} button="Сохранить" onSend={(t, p) => act("join", t, null, p)} /> : (
            <>
              <small>Цель на {days(s.sprint.length)}</small>
              <h2 style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{s.goal.text}</h2>
              <details style={{ marginTop: 8 }}>
                <summary style={{ fontSize: 14, fontWeight: 600, minHeight: 32, cursor: "pointer" }}>План на {days(s.sprint.length)}</summary>
                <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere", fontSize: 15 }}>{s.goal.plan}</p>
              </details>
              {s.canEditGoal && <button className={m("link")} onClick={() => setEdit("goal")}>Изменить цель и план</button>}
            </>
          )}
          {s.goal.outcome && !s.canFinish && <small style={{ marginTop: 6 }}>Итог: {label(s.goal.outcome)?.toLowerCase()}</small>}
          {s.canFinish && (
            <div style={{ marginTop: 14 }}>
              <small style={{ marginBottom: 8 }}>Получилось? За достигнутую цель +{points(SPRINT_XP.goal)}</small>
              <Choice value={s.goal.outcome} onPick={(o) => { setError(""); act("finish", "", o).catch((e) => setError(errorText(e))); }} />
              {error && <small className={m("err")} role="alert">{error}</small>}
            </div>
          )}
          {s.day < s.sprint.start && <small style={{ marginTop: 6 }}>{step(s)}</small>}
        </section>
      )}

      {s.goal && s.running && (
        <section className={m("panel")}>
          <div className={m("bar")}><h2>Сегодня</h2>{!!today?.points && <small>{today.points > 0 ? "+" : "−"}{points(Math.abs(today.points))}</small>}</div>
          {!today?.plan && !s.planOpen ? (
            <small style={{ marginTop: 4 }}>Сегодня без плана и отчёта. Новый день начнётся в полночь</small>
          ) : !today?.plan || edit === "plan" ? (
            <>
              <small style={{ marginTop: 4 }}>{s.planInTime ? `Пришлите до ${first ? REPORT_UNTIL_HOUR : PLAN_UNTIL_HOUR}:00 по Москве` : `${PLAN_UNTIL_HOUR}:00 прошло. Пришлите план сейчас, и минус за него снимется`}</small>
              <Entry key="plan" label="План на день" hint="Что сделаете сегодня" start={today?.plan || ""} button="Прислать план" onSend={(t) => act("plan", t)} />
            </>
          ) : (
            <div style={{ marginTop: 10 }}>
              <small>План</small><p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{today.plan}</p>
              {s.planInTime && !today.report && <button className={m("link")} onClick={() => setEdit("plan")}>Изменить план</button>}
            </div>
          )}
          {today?.plan && edit !== "plan" && (today.report && edit !== "report" ? (
            <div style={{ marginTop: 12 }}>
              <small>Отчёт: {label(today.outcome)?.toLowerCase()}</small><p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{today.report}</p>
              {s.reportOpen && <button className={m("link")} onClick={() => setEdit("report")}>Изменить отчёт</button>}
            </div>
          ) : s.reportOpen ? (
            <Entry key="report" label="Отчёт за день" hint="Что получилось, что помешало" start={today.report || ""} pick={today.outcome} button="Сдать отчёт" onSend={(t, o) => act("report", t, o)} />
          ) : (
            <small style={{ marginTop: 12 }}>{s.planOpen ? `Отчёт с ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00 по Москве` : "Время отчёта прошло. Завтра новый день"}</small>
          ))}
        </section>
      )}

      {s.goal && s.day >= s.sprint.start && (
        <section className={m("panel")}>
          <div className={m("bar")}><h2>Мои дни</h2><small>{points(own?.points || 0)}</small></div>
          <div className={m("days")}>
            {Array.from({ length: s.sprint.length }, (_, i) => {
              const id = nextDay(s.sprint.start, i), d = s.days.find((x) => x.day === id);
              const state = d && d.state !== "open" ? d.state : "";
              return <i key={id} className={m(`${state} ${id === s.day ? "now" : ""}`)} role="img" aria-label={`День ${i + 1}: ${state === "full" ? "закрыт" : state === "half" ? "есть план, ждёт отчёта" : state === "miss" ? "пропуск" : "пусто"}`}>{i + 1}</i>;
            })}
          </div>
          {s.running && <p style={{ fontSize: 14, marginTop: 10 }}>{s.streak > 0 ? `Подряд вовремя: ${days(s.streak)}. ` : ""}Ещё {days(left)}, и +{points(SPRINT_XP.streak)} бонусом</p>}
          <small style={{ marginTop: 10 }}>Белый день закрыт отчётом, пунктиром отмечен пропуск</small>
        </section>
      )}

      {s.list.length > 0 && (
        <>
          <h2 className={m("sub")}>Рейтинг спринта</h2>
          <section className={m("panel")} style={{ paddingTop: 8, paddingBottom: 8 }}>
            <Places list={s.list} note={(r) => `${r.days} ${plural(r.days, "день закрыт", "дня закрыто", "дней закрыто")}`} />
          </section>
        </>
      )}

      <section className={m("panel facts")}>
        {([
          [`План на день до ${PLAN_UNTIL_HOUR}:00`, SPRINT_XP.plan], [`Отчёт до ${REPORT_UNTIL_HOUR}:00`, SPRINT_XP.report],
          ["План выполнен", SPRINT_XP.done], ["Выполнен частично", SPRINT_XP.part],
          [`Каждые ${STREAK_DAYS} дня подряд вовремя`, SPRINT_XP.streak], ["Цель спринта достигнута", SPRINT_XP.goal],
          ["Не прислали план", SPRINT_XP.miss], ["Не прислали отчёт", SPRINT_XP.miss],
        ] as const).map(([t, v]) => <div key={t} className={m("bar")}><span style={{ fontSize: 15 }}>{t}</span><b style={{ flex: "none" }}>{v > 0 ? "+" : "−"}{points(Math.abs(v))}</b></div>)}
        <small>Время московское. В первый день план на день принимаем до {REPORT_UNTIL_HOUR}:00. Записаться можно в первые {JOIN_DAYS} дня. Счёт не опускается ниже нуля. Бот напомнит о плане и отчёте за час.</small>
        <small>{SPRINT_GIFT.title}: {SPRINT_GIFT.note.toLowerCase()}. Участники видят ваше имя и баллы, цель, планы и отчёты видите только вы.</small>
      </section>
    </>
  );
}
