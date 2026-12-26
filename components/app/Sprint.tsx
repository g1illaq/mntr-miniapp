"use client";

import { useEffect, useState, type ReactNode } from "react";
import { haptic } from "@/lib/client";
import {
  humanDate, JOIN_DAYS, OUTCOMES, PLAN_FROM_HOUR, PLAN_ITEMS, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR,
  SPRINT_GIFT, SPRINT_TEXT, SPRINT_WEEKS, SPRINT_XP, STREAK_DAYS, type Mark, type Outcome, type SprintDay, type SprintState,
} from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { plural, points } from "@/lib/gamification";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { LoadFailed, Places } from "./Rating";

type Live = Extract<SprintState, { day: string }>;
type Send = (action: string, body?: object) => Promise<void>;
const DAY = 86400000;
const nextDay = (start: string, i: number) => new Date(Date.parse(start) + i * DAY).toISOString().slice(0, 10);
const dayNo = (s: Live, day = s.day) => Math.round((Date.parse(day) - Date.parse(s.sprint.start)) / DAY) + 1;
const days = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
const PLAN_TIME = `с ${PLAN_FROM_HOUR}:00 до ${PLAN_UNTIL_HOUR}:00`, REPORT_TIME = `с ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00`;
// Спринт показываем, когда в него можно записаться, он идёт или ждёт итога
const visible = (s: SprintState | null): s is Live => !!s?.sprint && (s.canJoin || s.running || (s.canFinish && !!s.goal));

// Что сделать прямо сейчас
function step(s: Live): string {
  if (!s.goal) return s.canJoin ? `Запишите цель на ${days(s.sprint.length)}` : s.day < s.joinFrom ? `Запись откроется ${humanDate(s.joinFrom)}` : s.running ? "Запись закрыта" : "Спринт завершён";
  if (s.day > s.sprint.end) return s.canFinish && !s.goal.outcome ? "Подведите итог трёх недель" : "Спринт завершён";
  if (s.day < s.goal.from) return `Вы записаны. Ваш первый день ${humanDate(s.goal.from)}`;
  const t = s.days.find((d) => d.day === s.day);
  if (t?.plan === "open") return `Запишите план до ${PLAN_UNTIL_HOUR}:00`;
  if (t?.report === "open") return `Заполните отчёт до ${REPORT_UNTIL_HOUR}:00`;
  if (t?.plan === "wait") return `План откроется в ${PLAN_FROM_HOUR}:00`;
  if (t?.report === "wait") return `Отчёт откроется в ${REPORT_FROM_HOUR}:00`;
  return t?.report === "ok" ? `День закрыт, +${points(t.points)}` : "Завтра новый день";
}

export function SprintCard() {
  const { push } = useApp();
  const { data } = useCommunityData<SprintState>("sprint");
  if (!visible(data)) return null;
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
// Строка в разделе «Я»: видна тогда же, когда карточка на главной
export function SprintRow() {
  const { push } = useApp();
  const { data } = useCommunityData<SprintState>("sprint");
  return visible(data) && <button className={m("item")} onClick={() => push({ type: "sprint" })}><span><b>{data.sprint.title}</b><small>{step(data)}</small></span><Ico n="next" size={20} /></button>;
}

// Отправка с общей ошибкой и блокировкой кнопки
function useSend() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await f(); haptic("success"); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return { busy, run, error: error && <small className={m("err")} role="alert">{error}</small> };
}

function GoalForm({ s, send, onDone }: { s: Live; send: Send; onDone: () => void }) {
  const [text, setText] = useState(s.goal?.text || "");
  const [weeks, setWeeks] = useState(() => Array.from({ length: SPRINT_WEEKS }, (_, i) => s.goal?.weeks[i] || ""));
  const { busy, run, error } = useSend();
  return (
    <div className={m("stack")}>
      <label className={m("f")}>Моя цель
        <textarea value={text} maxLength={SPRINT_TEXT.max} rows={3} style={{ minHeight: 84 }} placeholder="Одна цель, которую можно проверить" onChange={(e) => setText(e.target.value)} />
      </label>
      {weeks.map((w, i) => (
        <label key={i} className={m("f")}>Неделя {i + 1}
          <input value={w} maxLength={PLAN_ITEMS.length} placeholder="Главное за неделю" onChange={(e) => setWeeks(weeks.map((x, k) => (k === i ? e.target.value : x)))} />
        </label>
      ))}
      {error}
      <button className={m("main")} disabled={busy || text.trim().length < SPRINT_TEXT.min} onClick={() => run(async () => { await send("join", { text, weeks }); onDone(); })}>
        {busy ? "Сохраняем…" : s.goal ? "Сохранить" : "Участвовать"}
      </button>
    </div>
  );
}

function GoalCard({ s, send }: { s: Live; send: Send }) {
  const [edit, setEdit] = useState(false);
  const { run, error } = useSend();
  const g = s.goal;
  if (!g || edit) {
    return (
      <section className={m("panel")}>
        <h2>{g || s.canJoin ? `Цель на ${days(s.sprint.length)}` : step(s)}</h2>
        {g || s.canJoin ? <GoalForm s={s} send={send} onDone={() => setEdit(false)} />
          : s.day < s.sprint.start && <small style={{ marginTop: 4 }}>Каждый день план {PLAN_TIME} и отчёт {REPORT_TIME}, и так {days(s.sprint.length)}</small>}
      </section>
    );
  }
  return (
    <section className={m("panel")}>
      <small>Моя цель на {days(s.sprint.length)}</small>
      <h2 style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{g.text}</h2>
      {g.weeks.some(Boolean) && (
        <ol className={m("weeks")}>{g.weeks.map((w, i) => w && <li key={i}><small>Неделя {i + 1}</small>{w}</li>)}</ol>
      )}
      {s.canEditGoal && <button className={m("link")} onClick={() => setEdit(true)}>Изменить цель</button>}
      {s.canFinish && (
        <div style={{ marginTop: 14 }}>
          <small style={{ marginBottom: 8 }}>Получилось? За достигнутую цель +{points(SPRINT_XP.goal)}</small>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} role="group" aria-label="Итог спринта">
            {OUTCOMES.map((o) => <button key={o.key} className={m("pill")} aria-pressed={g.outcome === o.key} onClick={() => run(() => send("finish", { outcome: o.key satisfies Outcome }))}>{o.label}</button>)}
          </div>
          {error}
        </div>
      )}
      {!s.canFinish && g.outcome && <small style={{ marginTop: 8 }}>Итог: {OUTCOMES.find((o) => o.key === g.outcome)!.label.toLowerCase()}</small>}
    </section>
  );
}

/* ── План и отчёт одного дня ─────────────────────────────────────── */
function Block({ title, state, got, wait, children }: { title: string; state: Mark; got: number; wait: string; children?: ReactNode }) {
  const note = { wait, open: "Можно заполнять", ok: `+${points(got)}`, miss: "Закрыто, 0 баллов" }[state];
  return (
    <section className={m(`panel block ${state}`)}>
      <div className={m("bar")}>
        <h2><i aria-hidden>{state === "ok" ? <Ico n="ok" size={16} /> : state === "miss" ? <Ico n="no" size={16} /> : null}</i>{title}</h2>
        <small>{note}</small>
      </div>
      {children}
    </section>
  );
}

function PlanForm({ day, send, onDone }: { day: SprintDay; send: Send; onDone: () => void }) {
  const [rows, setRows] = useState<string[]>(() => (day.items.length ? day.items.map((i) => i.text) : ["", "", ""]));
  const { busy, run, error } = useSend();
  const filled = rows.filter((r) => r.trim().length >= PLAN_ITEMS.min);
  return (
    <div className={m("stack")}>
      {rows.map((r, i) => (
        <label key={i} className={m("line")}>
          <i className={m(r.trim().length >= PLAN_ITEMS.min ? "tick on" : "tick")} aria-hidden>{r.trim().length >= PLAN_ITEMS.min ? <Ico n="ok" size={14} /> : i + 1}</i>
          <input value={r} maxLength={PLAN_ITEMS.length} aria-label={`Пункт ${i + 1}`} placeholder={i ? "Ещё одно дело" : "Главное дело дня"} onChange={(e) => setRows(rows.map((x, k) => (k === i ? e.target.value : x)))} />
        </label>
      ))}
      {rows.length < PLAN_ITEMS.max && <button className={m("link")} onClick={() => setRows([...rows, ""])}>Добавить пункт</button>}
      {error}
      <button className={m("main")} disabled={busy || !filled.length} onClick={() => run(async () => { await send("plan", { items: filled }); onDone(); })}>{busy ? "Сохраняем…" : "Сохранить план"}</button>
    </div>
  );
}

function ReportForm({ day, send, onDone }: { day: SprintDay; send: Send; onDone: () => void }) {
  const [rows, setRows] = useState(() => day.items.map((i) => ({ done: i.done, note: i.note })));
  const [text, setText] = useState(day.comment);
  const { busy, run, error } = useSend();
  const change = (i: number, patch: object) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className={m("stack")}>
      {day.items.map((it, i) => (
        <div key={i} className={m("check-row")}>
          <button className={m(rows[i].done ? "tick big on" : "tick big")} role="checkbox" aria-checked={rows[i].done} aria-label={it.text} onClick={() => { haptic("select"); change(i, { done: !rows[i].done }); }}>
            {rows[i].done && <Ico n="ok" size={18} />}
          </button>
          <div>
            <b>{it.text}</b>
            <input value={rows[i].note} maxLength={PLAN_ITEMS.length} aria-label={`Что вышло: ${it.text}`} placeholder={rows[i].done ? "Что получилось" : "Что помешало"} onChange={(e) => change(i, { note: e.target.value })} />
          </div>
        </div>
      ))}
      <label className={m("f")}>{day.items.length ? "Итог дня, если хотите добавить" : "Что сделали за день"}
        <textarea value={text} maxLength={SPRINT_TEXT.max} rows={2} style={{ minHeight: 76 }} placeholder="Одна-две фразы" onChange={(e) => setText(e.target.value)} />
      </label>
      {error}
      <button className={m("main")} disabled={busy || (!rows.some((r) => r.done) && text.trim().length < SPRINT_TEXT.min)} onClick={() => run(async () => { await send("report", { items: rows, text }); onDone(); })}>{busy ? "Сохраняем…" : "Сдать отчёт"}</button>
      {!rows.some((r) => r.done) && text.trim().length < SPRINT_TEXT.min && <small>Отметьте хотя бы один пункт или напишите итог дня</small>}
    </div>
  );
}

function DayBlocks({ s, day, send }: { s: Live; day: SprintDay; send: Send }) {
  const [edit, setEdit] = useState<"plan" | "report" | null>(null);
  const today = day.day === s.day, done = () => setEdit(null);
  const planForm = day.plan === "open" || (edit === "plan" && today && s.planOpen);
  const reportForm = day.report === "open" || (edit === "report" && today && s.reportOpen);
  return (
    <>
      <Block title="План" state={day.plan} got={day.planPoints} wait={`Откроется в ${PLAN_FROM_HOUR}:00`}>
        {planForm ? <PlanForm day={day} send={send} onDone={done} /> : day.plan === "ok" ? (
          <>
            <ul className={m("list")}>{day.items.map((i, k) => <li key={k}><i className={m("tick on")} aria-hidden><Ico n="ok" size={14} /></i><span>{i.text}</span></li>)}</ul>
            {today && s.planOpen && <button className={m("link")} onClick={() => setEdit("plan")}>Изменить до {PLAN_UNTIL_HOUR}:00</button>}
          </>
        ) : day.plan === "miss" && <small style={{ marginTop: 6 }}>План не записан {PLAN_TIME}</small>}
      </Block>
      <Block title="Отчёт" state={day.report} got={day.reportPoints} wait={`Откроется в ${REPORT_FROM_HOUR}:00`}>
        {reportForm ? <ReportForm day={day} send={send} onDone={done} /> : day.report === "ok" ? (
          <>
            <ul className={m("list")}>{day.items.map((i, k) => (
              <li key={k}><i className={m(i.done ? "tick on" : "tick off")} role="img" aria-label={i.done ? "Сделано" : "Не сделано"}><Ico n={i.done ? "ok" : "no"} size={14} /></i><span>{i.text}{i.note && <small>{i.note}</small>}</span></li>
            ))}</ul>
            {day.comment && <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere", fontSize: 15, marginTop: 10 }}>{day.comment}</p>}
            {today && s.reportOpen && <button className={m("link")} onClick={() => setEdit("report")}>Изменить до {REPORT_UNTIL_HOUR}:00</button>}
          </>
        ) : day.report === "miss" && <small style={{ marginTop: 6 }}>Отчёт не сдан {REPORT_TIME}</small>}
      </Block>
      {day.bonus && <p className={m("bonus")}>{STREAK_DAYS} полных дня подряд: ещё +{points(SPRINT_XP.streak)}</p>}
    </>
  );
}

export function SprintView() {
  const { pop } = useApp();
  const { data, failed, load, send } = useCommunityData<SprintState>("sprint");
  // Окна открываются и закрываются по часам: обновляем экран, пока он открыт
  useEffect(() => {
    const tick = () => { if (!document.hidden) load(); };
    const t = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [load]);
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Загружаем спринт…</p>)}
      {data && !data.sprint && <section className={m("panel")}><h2>Спринтов пока нет</h2></section>}
      {data?.sprint && <Body key={data.day} s={data} send={(action, body) => send({ action, sprint: data.sprint.id, day: data.day, ...body })} />}
    </main>
  );
}

function Body({ s, send }: { s: Live; send: Send }) {
  const own = s.list.find((r) => r.mine);
  const [picked, setPicked] = useState(s.days.at(-1)?.day);
  const day = s.days.find((d) => d.day === picked) || s.days.at(-1), n = day ? dayNo(s, day.day) : 0;

  return (
    <>
      <h1 className={m("big")} style={{ fontSize: 36 }}>{s.sprint.title}<b>{s.running ? `День ${dayNo(s)} из ${s.sprint.length}` : days(s.sprint.length)}</b></h1>
      <p style={{ color: "var(--soft)" }}>{humanDate(s.sprint.start)} – {humanDate(s.sprint.end)}{s.sprint.team && ". Видит только команда"}</p>

      <GoalCard s={s} send={send} />

      {s.goal && day && (
        <>
          <section className={m("panel")}>
            <div className={m("bar")}><h2>Мои дни</h2><b style={{ fontWeight: 600 }}>{points(own?.points || 0)}</b></div>
            <div className={m("days")}>
              {Array.from({ length: s.sprint.length }, (_, i) => {
                const id = nextDay(s.sprint.start, i), d = s.days.find((x) => x.day === id);
                const says = { wait: "ждёт", open: "открыт", ok: "заполнен", miss: "пропущен" };
                return (
                  <button key={id} disabled={!d} aria-pressed={id === day.day} onClick={() => { haptic("select"); setPicked(id); }}
                    aria-label={`День ${i + 1}${d ? `: план ${says[d.plan]}, отчёт ${says[d.report]}, ${points(d.points)}` : ""}`}>
                    {i + 1}<span aria-hidden><i className={m(d?.plan || "wait")} /><i className={m(d?.report || "wait")} /></span>
                  </button>
                );
              })}
            </div>
            <small style={{ marginTop: 10 }}>Под числом план и отчёт: зелёный заполнен, красный пропущен</small>
            {s.running && <p style={{ fontSize: 14, marginTop: 8 }}>{s.streak > 0 && `Полных дней подряд: ${s.streak}. `}Ещё {days(STREAK_DAYS - (s.streak % STREAK_DAYS))}, и +{points(SPRINT_XP.streak)} бонусом</p>}
          </section>
          <div className={m("bar")}>
            <h2 className={m("sub")}>{day.day === s.day ? "Сегодня" : `День ${n}`}, {humanDate(day.day)}</h2>
            <b style={{ fontWeight: 600 }}>{day.points ? `+${points(day.points)}` : "0 баллов"}</b>
          </div>
          <DayBlocks key={day.day} s={s} day={day} send={send} />
        </>
      )}
      {s.goal && !day && <section className={m("panel")}><h2>{step(s)}</h2><small style={{ marginTop: 4 }}>План {PLAN_TIME}, отчёт {REPORT_TIME} по Москве</small></section>}

      {s.list.length > 0 && (
        <>
          <h2 className={m("sub")}>Рейтинг спринта</h2>
          <section className={m("panel")} style={{ paddingTop: 8, paddingBottom: 8 }}>
            <Places list={s.list} note={(r) => `${r.days} ${plural(r.days, "полный день", "полных дня", "полных дней")}`} />
          </section>
        </>
      )}

      <section className={m("panel facts")}>
        {([
          [`План ${PLAN_TIME}`, SPRINT_XP.plan], [`Отчёт ${REPORT_TIME}`, SPRINT_XP.report],
          ["Все пункты сделаны", SPRINT_XP.done], ["Сделана часть", SPRINT_XP.part],
          [`Каждые ${STREAK_DAYS} полных дня подряд`, SPRINT_XP.streak], ["Цель спринта достигнута", SPRINT_XP.goal],
        ] as const).map(([t, v]) => <div key={t} className={m("bar")}><span style={{ fontSize: 15 }}>{t}</span><b style={{ flex: "none" }}>+{points(v)}</b></div>)}
        <small>Время московское. Не заполнили вовремя: блок закрывается и баллов не даёт. Записаться можно в первые {JOIN_DAYS} дня. Бот напомнит, когда откроются план и отчёт.</small>
        <small>{SPRINT_GIFT.title}: {SPRINT_GIFT.note.toLowerCase()}. Участники видят ваше имя и баллы, а цель, планы и отчёты только команда MNTR.</small>
      </section>
    </>
  );
}
