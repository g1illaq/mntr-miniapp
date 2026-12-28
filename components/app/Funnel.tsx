"use client";
import { useState } from "react";
import { isWorkshopSource, WORKSHOP, type BotVisit, type FunnelState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { useApp } from "./ctx";
import { m } from "./dawn";
import { Chips, Head, Meter, number, Table, Tiles } from "./PanelPages";

const BOT = "https://t.me/mntrcomm_bot";
const urlOf = (source: string) => BOT + (source ? `?start=${source}` : "");
const ACCESS: Record<BotVisit["access"], [string, string]> = { paid: ["ok", "оплатил"], trial: ["ok", "пробный период"], grant: ["ok", "выдан вами"], "": ["", ""] };
const dayOf = (at: string) => new Date(at).toLocaleDateString("en-CA", { timeZone: "Europe/Moscow" });
const when = (at: string) => new Date(at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const rub = (n: number) => `${number(Math.round(n))} ₽`;
const people = (list: { user: number }[]) => new Set(list.map((v) => v.user)).size;
const share = (n: number, all: number) => (all ? Math.round((n / all) * 100) : 0);
const PERIODS = [["1", "Сегодня"], ["7", "Неделя"], ["30", "Месяц"], ["all", "Всё время"]] as const;

// Что сделали люди: каждый шаг в людях, а не в нажатиях
function stepsOf(visits: BotVisit[], sales: FunnelState["sales"]) {
  const buyers = new Set(sales.map((s) => s.user));
  return { start: people(visits), open: people(visits.filter((v) => v.opened)), pay: people(visits.filter((v) => v.pay)), buy: people(visits.filter((v) => buyers.has(v.user))) };
}

function NewLink({ taken, send, close }: { taken: string[]; send: (b: unknown) => Promise<void>; close: () => void }) {
  const [title, setTitle] = useState(""), [tag, setTag] = useState(""), [free, setFree] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const clean = tag.trim().toLowerCase(), source = (free ? "workshop-" : "") + clean;
  const wrong = !clean ? "" : !/^[a-z0-9_-]{1,40}$/.test(clean) ? "Только латиница, цифры и дефис, без пробелов" : !free && (isWorkshopSource(clean) || clean === "panel") ? "Эта метка занята, придумайте другую" : taken.includes(source) ? "Такая ссылка уже есть" : "";
  const save = async () => {
    setBusy(true); setError("");
    try { await send({ source, title }); close(); } catch (e) { setError(errorText(e)); setBusy(false); }
  };
  return (
    <section className="m-panel" style={{ maxWidth: 560 }}>
      <h2>Новая ссылка</h2>
      <div className={m("stack")} style={{ marginTop: 14 }}>
        <label className={m("f")}>Название для себя<input value={title} maxLength={80} placeholder="Например: сторис 29 декабря" onChange={(e) => setTitle(e.target.value)} /></label>
        <label className={m("f")}>Метка: латиница, цифры и дефис<input value={tag} maxLength={40} autoCapitalize="off" autoComplete="off" spellCheck={false} placeholder="stories-29" onChange={(e) => setTag(e.target.value)} /></label>
        <Chips value={free ? "free" : "usual"} set={(v) => setFree(v === "free")} list={[["usual", "Обычная оплата"], ["free", `${WORKSHOP.days} дней бесплатно`]]} />
        {wrong ? <small className={m("err")}>{wrong}</small> : clean && <p style={{ overflowWrap: "anywhere" }}><b>{urlOf(source)}</b></p>}
        {error && <small className={m("err")} role="alert">{error}</small>}
        <div className={m("btns")}>
          <button className={m("pill")} onClick={close}>Отмена</button>
          <button className={m("main")} disabled={busy || !clean || !!wrong || !title.trim()} onClick={save}>{busy ? "Сохраняем…" : "Создать ссылку"}</button>
        </div>
      </div>
    </section>
  );
}

// От ссылки до денег: кто нажал «Старт», по какой ссылке пришёл и дошёл ли до оплаты
export function FunnelPage() {
  const { today } = useApp().community.state;
  const { data, failed, load, send } = useCommunityData<FunnelState>("visits");
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("all"), [only, setOnly] = useState("all"), [find, setFind] = useState("");
  const [adding, setAdding] = useState(false), [copied, setCopied] = useState<string | null>(null);
  const head = "Кто открыл бот, по какой ссылке пришёл и дошёл ли до оплаты";
  if (!data) return <><Head title="Ссылки и продажи" note={head} /><section className="m-panel">{failed ? <>Данные не загрузились. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;

  const from = period === "all" ? "" : new Date(Date.parse(today) - (Number(period) - 1) * 864e5).toISOString().slice(0, 10);
  const visits = data.visits.filter((v) => dayOf(v.at) >= from), here = new Set(visits.map((v) => v.user + ":" + v.source));
  const sales = data.sales.filter((s) => here.has(s.user + ":" + s.source)); // продажи людей, пришедших за период
  const titles = new Map([["", "Обычная ссылка"], ["workshop", "Воркшоп"], ...data.links.map((l) => [l.source, l.title] as [string, string])]);
  const nameOf = (s: string) => titles.get(s) ?? s;
  const sources = [...new Set([...titles.keys(), ...data.visits.map((v) => v.source)])];
  const all = stepsOf(visits, sales), income = sales.reduce((n, s) => n + s.amount, 0);
  const funnel = [["Открыли бот", all.start], ["Открыли приложение", all.open], ["Нажали «Оплатить»", all.pay], ["Оформили подписку", all.buy]] as const;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(urlOf(s)); setCopied(s); } catch { prompt("Скопируйте ссылку", urlOf(s)); } };
  const word = find.trim().toLowerCase().replace(/^@/, "");
  const rows = visits.filter((v) => (only === "all" || "s:" + v.source === only) && `${v.name} ${v.username} ${v.user}`.toLowerCase().includes(word));
  const stepOf = (v: BotVisit) => (v.pay ? "нажал «Оплатить»" : v.opened ? "открыл приложение" : "открыл бот");
  return (
    <>
      <Head title="Ссылки и продажи" note={head}><button className="mn-primary" onClick={() => setAdding(true)}>Новая ссылка</button></Head>
      {adding && <NewLink taken={sources} send={send} close={() => setAdding(false)} />}
      <Chips value={period} set={setPeriod} list={PERIODS} />
      <Tiles list={[["Открыли бот", all.start, "нажали «Старт», в людях"], ["Оформили подписку", all.buy, "вместе с пробной"], ["До подписки доходит", `${share(all.buy, all.start)}%`, "из открывших бот"], ["Выручка", rub(income), "от пришедших за период"]]} />
      <section className="m-panel">
        <h2>Путь до оплаты</h2><small>Каждый шаг считаем в людях</small>
        {funnel.map(([name, n], i) => (
          <div key={name} className="mn-share"><span>{name}<b>{number(n)}{i > 0 && all.start > 0 && ` · ${share(n, all.start)}%`}</b></span><Meter share={all.start ? n / all.start : 0} /></div>
        ))}
      </section>
      <Table heads={["Ссылка", ">Открыли бот", ">Нажали «Оплатить»", ">Подписались", ">Выручка", ""]} rows={sources.map((s) => {
        const mine = visits.filter((v) => v.source === s), sold = sales.filter((x) => x.source === s), n = stepsOf(mine, sold);
        return { key: "s:" + s, cells: [
          <span key="n"><b>{nameOf(s)}</b><small>{urlOf(s).replace("https://", "")}</small></span>, number(n.start), number(n.pay), n.start ? `${number(n.buy)} · ${share(n.buy, n.start)}%` : "0", rub(sold.reduce((x, p) => x + p.amount, 0)),
          <button key="c" className="mn-link" aria-label={`Скопировать ссылку: ${nameOf(s)}`} onClick={() => copy(s)}>{copied === s ? "Скопировано" : "Копировать"}</button>,
        ] };
      })} />
      <h2 style={{ marginTop: 10 }}>Кто открыл бот</h2>
      <Chips value={only} set={setOnly} list={[["all", `Все · ${all.start}`], ...sources.map((s) => ["s:" + s, `${nameOf(s)} · ${visits.filter((v) => v.source === s).length}`] as const)]} />
      <input className="mn-find" type="search" aria-label="Поиск по открывшим бот" placeholder="Имя, @username или ID" value={find} onChange={(e) => setFind(e.target.value)} />
      <Table heads={["Кто", "По какой ссылке", "Когда", "Докуда дошёл"]} empty={data.visits.length ? "Никого не нашли" : "Пока никого. Человек появится здесь, когда нажмёт «Старт»"} rows={rows.map((v) => {
        const [tone, text] = ACCESS[v.access];
        return { key: v.user + ":" + v.source, cells: [
          <span key="w"><b>{v.name || (v.username ? "@" + v.username : "ID " + v.user)}</b><small>{v.username ? "@" + v.username : "ID " + v.user}</small></span>,
          nameOf(v.source), when(v.at), <span key="a" className={`mn-badge ${tone}`}>{text || stepOf(v)}</span>,
        ] };
      })} />
    </>
  );
}
