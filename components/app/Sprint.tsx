"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { humanDate, OUTCOMES, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, SPRINT_GIFT, SPRINT_TEXT, SPRINT_XP, type Outcome, type SprintState } from "@/lib/community";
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
  if (!s.goal) return s.canJoin ? "Запишите цель на три недели" : s.day < s.joinFrom ? `Запись откроется ${humanDate(s.joinFrom)}` : "Спринт завершён";
  if (s.canFinish && !s.goal.outcome && s.day > s.sprint.end) return "Подведите итог трёх недель";
  if (s.day < s.sprint.start) return `Вы записаны. Старт ${humanDate(s.sprint.start)}`;
  if (!s.running) return "Спринт завершён";
  const today = s.days.find((d) => d.day === s.day);
  if (!today) return "Запишите цель на сегодня";
  return today.report ? "День закрыт" : s.evening ? "Напишите отчёт за день" : `Отчёт откроется в ${REPORT_FROM_HOUR}:00`;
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

function Entry({ label, hint, button, start = "", pick, onSend }: { label: string; hint: string; button: string; start?: string; pick?: Outcome | null; onSend: (text: string, outcome: Outcome | null) => Promise<void> }) {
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
      <button className={m("main")} disabled={busy || text.trim().length < SPRINT_TEXT.min || (pick !== undefined && !outcome)} onClick={send}>{busy ? "Сохраняем…" : button}</button>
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
  const [edit, setEdit] = useState<"plan" | "report" | null>(null);
  const [error, setError] = useState("");
  const act = async (action: string, text = "", outcome: Outcome | null = null) => {
    await send({ action, sprint: s.sprint.id, day: s.day, text, outcome });
    setEdit(null);
  };
  const today = s.days.find((d) => d.day === s.day);
  const own = s.list.find((r) => r.mine), label = (o: Outcome | null) => OUTCOMES.find((x) => x.key === o)?.label;

  return (
    <>
      <h1 className={m("big")} style={{ fontSize: 36 }}>{s.sprint.title}<b>{s.sprint.length} {plural(s.sprint.length, "день", "дня", "дней")}</b></h1>
      <p style={{ color: "var(--soft)" }}>{humanDate(s.sprint.start)} – {humanDate(s.sprint.end)}{s.running && `, сегодня день ${dayNo(s)}`}{s.sprint.team && ". Видит только команда"}</p>

      {!s.goal && (
        <section className={m("panel")}>
          <h2>{s.canJoin ? "Цель на три недели" : step(s)}</h2>
          {s.canJoin ? (
            <>
              <small style={{ marginTop: 4 }}>После записи её не поменять. Видите её только вы</small>
              <Entry label="Чего хотите добиться" hint="Одна цель, которую можно проверить" button="Участвовать" onSend={(t) => act("join", t)} />
            </>
          ) : s.day < s.sprint.start && <small style={{ marginTop: 4 }}>Утром цель на день, вечером отчёт, и так {s.sprint.length} {plural(s.sprint.length, "день", "дня", "дней")}</small>}
        </section>
      )}

      {s.goal && (
        <section className={m("panel")}>
          <small>Цель на три недели</small>
          <h2 style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{s.goal.text}</h2>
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
          <div className={m("bar")}><h2>Сегодня</h2>{today && <small>{points(today.points)}</small>}</div>
          {!today || edit === "plan" ? (
            <>
              {!today && !s.morning && <small style={{ marginTop: 4 }}>Утро прошло: цель можно записать, но баллов за неё не будет</small>}
              <Entry key="plan" label="Цель на день" hint="Что сделаете сегодня" start={today?.plan} button="Записать цель" onSend={(t) => act("plan", t)} />
            </>
          ) : (
            <div style={{ marginTop: 10 }}>
              <small>Цель</small><p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{today.plan}</p>
              {s.morning && !today.report && <button className={m("link")} onClick={() => setEdit("plan")}>Изменить цель</button>}
            </div>
          )}
          {today && edit !== "plan" && (today.report && edit !== "report" ? (
            <div style={{ marginTop: 12 }}>
              <small>Отчёт: {label(today.outcome)?.toLowerCase()}</small><p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{today.report}</p>
              {s.evening && <button className={m("link")} onClick={() => setEdit("report")}>Изменить отчёт</button>}
            </div>
          ) : s.evening ? (
            <Entry key="report" label="Отчёт за день" hint="Что получилось, что помешало" start={today.report || ""} pick={today.outcome} button="Сдать отчёт" onSend={(t, o) => act("report", t, o)} />
          ) : (
            <small style={{ marginTop: 12 }}>Отчёт откроется в {REPORT_FROM_HOUR}:00 по Москве</small>
          ))}
        </section>
      )}

      {s.goal && s.day >= s.sprint.start && (
        <section className={m("panel")}>
          <div className={m("bar")}><h2>Мои дни</h2><small>{points(own?.points || 0)}</small></div>
          <div className={m("days")}>
            {Array.from({ length: s.sprint.length }, (_, i) => {
              const id = nextDay(s.sprint.start, i), d = s.days.find((x) => x.day === id);
              const state = d?.report ? "full" : d ? "half" : "";
              return <i key={id} className={m(`${state} ${id === s.day ? "now" : ""}`)} role="img" aria-label={`День ${i + 1}: ${state === "full" ? "закрыт" : state === "half" ? "есть цель, нет отчёта" : "пусто"}`}>{i + 1}</i>;
            })}
          </div>
          <small style={{ marginTop: 10 }}>Белый день закрыт отчётом, серый только с целью</small>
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
          [`Цель на день до ${PLAN_UNTIL_HOUR}:00`, SPRINT_XP.plan], [`Отчёт с ${REPORT_FROM_HOUR}:00 до 3:00`, SPRINT_XP.report],
          ["День выполнен", SPRINT_XP.done], ["Выполнен частично", SPRINT_XP.part], ["Цель трёх недель достигнута", SPRINT_XP.goal],
        ] as const).map(([t, v]) => <div key={t} className={m("bar")}><span style={{ fontSize: 15 }}>{t}</span><b style={{ flex: "none" }}>+{points(v)}</b></div>)}
        <small>{SPRINT_GIFT.title}: {SPRINT_GIFT.note.toLowerCase()}. Время московское. Участники видят ваше имя и баллы, цели и отчёты видите только вы.</small>
      </section>
    </>
  );
}
