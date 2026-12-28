"use client";
import { useRef, useState } from "react";
import { addMonths, GRANT_MAX, parseWho, splitWho, type Grant } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { useApp } from "./ctx";
import { m } from "./dawn";
import { Chips, Head, Table, Tiles } from "./PanelPages";

const SOON = 7, TERMS = [[1, "1 месяц"], [3, "3 месяца"], [6, "6 месяцев"], [12, "1 год"]] as const;
type Status = "on" | "soon" | "over";
const BADGE: Record<Status, [string, string]> = { on: ["ok", "открыт"], soon: ["warn", "скоро закончится"], over: ["bad", "закрыт"] };
const day = (d: string) => new Date(d).toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).replace(" г.", "");
const leftOf = (until: string, today: string) => Math.round((Date.parse(until) - Date.parse(today)) / 864e5) + 1;
const statusOf = (until: string, today: string): Status => { const n = leftOf(until, today); return n <= 0 ? "over" : n <= SOON ? "soon" : "on"; };
const title = (g: Grant) => g.name || (g.username ? "@" + g.username : "ID " + g.user);

interface Form { id?: number; who: string; until: string; note: string }

// Доступ, выданный вручную: кому и до какого дня
export function GrantsPage() {
  const { today } = useApp().community.state;
  const { data, failed, load, send } = useCommunityData<Grant[]>("grants");
  const [form, setForm] = useState<Form | null>(null), [only, setOnly] = useState<"all" | Status>("all"), [find, setFind] = useState("");
  const [sure, setSure] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const date = useRef<HTMLInputElement>(null);
  // Календарь открываем сразу; где браузер этого не умеет, просто ставим курсор в поле
  const pickDate = () => { date.current?.focus(); try { date.current?.showPicker(); } catch {} };
  const open = (f: Form | null) => { setForm(f); setSure(""); setError(""); };
  const act = async (body: object) => {
    setBusy(true); setError("");
    try { await send(body); open(null); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const note = "Выдайте доступ вручную и выберите последний день";
  if (!data) return <><Head title="Доступы" note={note} /><section className="m-panel">{failed ? <>Доступы не загрузились. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;

  if (form) {
    const people = splitWho(form.who), bad = people.filter((x) => !parseWho(x)), old = data.find((g) => g.id === form.id), base = old && old.until > today ? old.until : today;
    const ask = (action: "close" | "delete", first: string, second: string) => (
      <button className={m("link")} disabled={busy} onClick={() => (sure === action ? act({ action, id: form.id }) : setSure(action))}>{sure === action ? second : first}</button>
    );
    return (
      <>
        <Head title={old ? title(old) : "Выдать доступ"} note={old ? `Сейчас: ${statusOf(old.until, today) === "over" ? "закрыт" : `открыт до ${day(old.until)}`}` : note} />
        <section className="m-panel" style={{ maxWidth: 560 }}>
          <div className={m("stack")}>
            {!old && <label className={m("f")}>Кому: @username или ID, можно сразу списком<textarea rows={4} value={form.who} maxLength={20000} autoCapitalize="off" autoComplete="off" spellCheck={false} placeholder={"@username\n@username"} onChange={(e) => setForm({ ...form, who: e.target.value })} /></label>}
            {!old && (bad.length ? <small className={m("err")}>Не похоже на @username или ID: {bad.slice(0, 5).join(", ")}</small> : people.length > GRANT_MAX ? <small className={m("err")}>За один раз можно до {GRANT_MAX} человек, сейчас {people.length}</small> : people.length > 1 && <small>Доступ получат: <b>{people.length}</b></small>)}
            <div>
              <small>{old && base === old.until ? "Продлить на" : "На сколько открыть"}</small>
              <Chips value={String(TERMS.find(([n]) => addMonths(base, n) === form.until)?.[0] ?? "own")} set={(v) => v === "own" ? pickDate() : setForm({ ...form, until: addMonths(base, Number(v)) })} list={[...TERMS.map(([n, t]) => [String(n), t] as const), ["own", "Своя дата"]]} />
            </div>
            <label className={m("f")}>До какого дня открыт доступ, можно выбрать любой<input ref={date} type="date" min={today} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} /></label>
            <label className={m("f")}>Заметка для себя<input value={form.note} maxLength={200} placeholder="Например: перевела со старой подписки" onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            {form.until >= today && <p>Приложение будет открыто <b>до {day(form.until)}</b> включительно, потом вместо него откроются тарифы.</p>}
            {error && <small className={m("err")} role="alert">{error}</small>}
            <div className={m("btns")}>
              <button className={m("pill")} onClick={() => open(null)}>Отмена</button>
              <button className={m("main")} disabled={busy || !form.until || (!old && (!people.length || !!bad.length || people.length > GRANT_MAX))} onClick={() => act({ action: "save", ...form })}>{busy ? "Сохраняем…" : old ? "Сохранить" : "Выдать доступ"}</button>
            </div>
            {old && <>
              {statusOf(old.until, today) !== "over" && ask("close", "Закрыть доступ сейчас", "Точно закрыть? Нажмите ещё раз")}
              {ask("delete", "Удалить запись", "Точно удалить? Нажмите ещё раз")}
              <small>Закрыть: человек увидит тарифы в течение 10 минут, даже если состоит в канале. Удалить: дата больше не действует, вход решают оплата и канал.</small>
            </>}
          </div>
        </section>
      </>
    );
  }

  const by = (s: Status) => data.filter((g) => statusOf(g.until, today) === s).length;
  const word = find.trim().toLowerCase().replace(/^@/, "");
  const rows = data.filter((g) => (only === "all" || statusOf(g.until, today) === only) && `${g.name} ${g.username} ${g.user ?? ""} ${g.note}`.toLowerCase().includes(word));
  return (
    <>
      <Head title="Доступы" note={note}><button className="mn-primary" onClick={() => open({ who: "", until: addMonths(today, 1), note: "" })}>Выдать доступ</button></Head>
      <Tiles list={[["Открыт", by("on") + by("soon"), "сейчас в приложении"], ["Скоро закончится", by("soon"), `в ближайшие ${SOON} дней`], ["Закрыт", by("over"), "видят тарифы"]]} />
      <Chips value={only} set={setOnly} list={[["all", "Все"], ["on", "Открыт"], ["soon", "Скоро закончится"], ["over", "Закрыт"]]} />
      <input className="mn-find" type="search" aria-label="Поиск доступа" placeholder="Имя, @username или заметка" value={find} onChange={(e) => setFind(e.target.value)} />
      <Table heads={["Кто", "Доступ до", ">Осталось дней", "Доступ", "Заметка"]} empty={data.length ? "Никого не нашли" : "Вы ещё никому не выдавали доступ"} rows={rows.map((g) => {
        const s = statusOf(g.until, today), [tone, name] = BADGE[s];
        return { key: g.id, open: () => open({ id: g.id, who: "", until: g.until < today ? addMonths(today, 1) : g.until, note: g.note }), cells: [
          <span key="w"><b>{title(g)}</b><small>{g.user === null ? "ещё не заходил" : g.name && g.username ? "@" + g.username : ""}</small></span>,
          <b key="d">{day(g.until)}</b>, Math.max(0, leftOf(g.until, today)), <span key="s" className={`mn-badge ${tone}`}>{name}</span>, <span key="n">{g.note || "–"}</span>,
        ] };
      })} />
    </>
  );
}
