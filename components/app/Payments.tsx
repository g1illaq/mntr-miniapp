"use client";
import { useState, type ReactNode } from "react";
import type { Payment, PaymentsState } from "@/lib/community";
import { useCommunityData } from "@/lib/community-client";
import { plural } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Chips, Head, number, Table, Tiles } from "./PanelPages";

const PERIODS: Record<string, string> = { weekly: "1 неделя", monthly: "1 месяц", quarterly: "3 месяца", halfyearly: "6 месяцев", yearly: "1 год", onetime: "разовая", trial: "пробный период" };
const KIND = { new: "Новая подписка", renewed: "Продление", cancelled: "Отмена" } as const;
const SIGN: Record<string, string> = { rub: "₽", eur: "€", usd: "$" };
const DAY = 86400000, SOON = 7;
const money = (n: number, currency: string) => `${number(n)} ${SIGN[currency] || currency.toUpperCase()}`;
const day = (at: string) => new Date(at).toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "short", year: "numeric" }).replace(" г.", "");
const total = (list: Payment[]) => {
  const sums = new Map<string, number>();
  for (const p of list) if (p.amount) sums.set(p.currency, (sums.get(p.currency) || 0) + p.amount);
  return [...sums].map(([c, n]) => money(n, c)).join(" + ") || "0 ₽";
};
const term = (p: Payment) => (p.type === "gift" ? "подарок, " : "") + (PERIODS[p.period] || p.period || "срок не указан");

// Дата и время по Москве: «31 дек. 2026, 16:26»
const moment = (at: string | number) => { const d = new Date(at); return `${day(d.toISOString())}, ${d.toLocaleTimeString("ru-RU", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit" })}`; };
const when = (at: string) => { const [d, t] = moment(at).split(", "); return <span className="mn-when"><b>{d}</b><small>{t}</small></span>; };

type Status = "on" | "soon" | "off" | "over";
// Доступ до конца оплаченного срока; отмена значит, что подписка больше не продлится
const statusOf = (p: Payment, now: number): Status => {
  const left = p.until ? Date.parse(p.until) - now : Infinity;
  return left <= 0 ? "over" : p.kind === "cancelled" ? "off" : left < SOON * DAY ? "soon" : "on";
};
const BADGE: Record<Status, [string, string]> = { on: ["ok", "активна"], soon: ["warn", "скоро продление"], off: ["warn", "отменена"], over: ["bad", "закончилась"] };
const Buyer = ({ p }: { p: Payment }) => <span><b>{p.name || (p.username ? "@" + p.username : "ID " + p.user)}</b><small>{[p.name && p.username && "@" + p.username, !p.member && "без анкеты"].filter(Boolean).join(", ")}</small></span>;

// Одна строка на человека. Подписок может быть несколько: показываем ту, что продлится, а если такой нет, ту, что дольше действует
interface Person { user: number; now: Payment; paid?: Payment; all: Payment[] }
function peopleOf(list: Payment[], now: number): Person[] {
  const by = new Map<number, Payment[]>();
  for (const p of list) by.set(p.user, [...(by.get(p.user) || []), p]);
  const rank = (p: Payment) => (statusOf(p, now) === "over" ? 0 : p.kind === "cancelled" ? 1 : 2);
  return [...by].map(([user, all]) => {
    const last = all.filter((p, i) => all.findIndex((x) => x.subscription === p.subscription) === i);
    const cur = last.sort((a, b) => rank(b) - rank(a) || Date.parse(b.until || "2100") - Date.parse(a.until || "2100"))[0];
    return { user, all, now: cur, paid: all.find((p) => p.subscription === cur.subscription && p.kind !== "cancelled") };
  });
}
const Paid = ({ p }: { p?: Payment }) => (p ? <>{when(p.at)}{p.type === "trial" && <small>начал пробный</small>}</> : <small>раньше, даты нет</small>);
// Когда спишется следующий платёж. Отмена, подарок и разовая покупка сами не продлеваются
function Next({ p, now }: { p: Payment; now: number }) {
  if (!p.until || p.kind === "cancelled" || p.type === "gift" || p.period === "onetime") return <span><b>не будет</b>{p.until && <small>доступ {Date.parse(p.until) > now ? "до" : "был до"} {moment(p.until)}</small>}</span>;
  const left = Math.ceil((Date.parse(p.until) - now) / DAY);
  return <>{when(p.until)}<small>{left <= 0 ? "ждали, оплата не пришла" : `через ${left} ${plural(left, "день", "дня", "дней")}`}</small></>;
}

// Оплаты в карточке участника
export function MemberPayments({ id }: { id: number }) {
  const { data } = useCommunityData<PaymentsState>(`payments?member=${id}`), [now] = useState(() => Date.now());
  if (!data) return null;
  const x = peopleOf(data.list, now)[0];
  if (!x) return <small>Оплат через Tribute не видно</small>;
  const rows: [string, ReactNode][] = [["Тариф", term(x.now)], ["Оплата", x.paid ? moment(x.paid.at) : "раньше, даты нет"], ["Следующая оплата", <Next key="n" p={x.now} now={now} />], ["Оплачено всего", total(x.all)]];
  return <dl style={{ margin: "10px 0 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px 18px" }}>{rows.map(([k, v]) => <div key={k}><dt><small>{k}</small></dt><dd style={{ margin: "2px 0 0", fontWeight: 500 }}>{v}</dd></div>)}</dl>;
}

type Only = "all" | Status | "left" | "history";
export function PaymentsPage() {
  const { push } = useApp();
  const { data, failed, load } = useCommunityData<PaymentsState>("payments");
  const [only, setOnly] = useState<Only>("all"), [find, setFind] = useState("");
  const [now] = useState(() => Date.now());
  if (!data) return <><Head title="Оплаты" note="Подписки из Tribute" /><section className="m-panel">{failed ? <>Оплаты не загрузились. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;
  const list = data.list, paid = list.filter((p) => p.kind !== "cancelled" && now - Date.parse(p.at) < 30 * DAY);
  const people = peopleOf(list, now), by = (s: Status) => people.filter((x) => statusOf(x.now, now) === s).length;
  const inChat = (user: number) => data.inChat[user] as boolean | undefined, known = people.filter((x) => inChat(x.user) !== undefined).length;
  const seek = (p: Payment) => `${p.name} ${p.username} ${p.user}`.toLowerCase().includes(find.trim().toLowerCase().replace(/^@/, ""));
  const several = new Set(list.map((p) => p.subscription)).size > 1;
  const open = (p: Payment) => (p.member ? () => push({ type: "admin", member: p.member! }) : undefined);
  const rows = only === "history" ? list.filter(seek) : [];
  const shown = people.filter((x) => seek(x.now) && (only === "all" || (only === "left" ? inChat(x.user) === false : statusOf(x.now, now) === only)));
  return (
    <>
      <Head title="Оплаты" note={`Подписка Mentor Community из Tribute${list.length ? `, оплаты с ${day(list[list.length - 1].at)}` : ""}. Время московское`} />
      {!data.connected && <section className="m-panel"><h2>Tribute ещё не подключён</h2><small>Оплаты начнут появляться здесь после подключения ключа. Прошлые оплаты Tribute не передаёт.</small></section>}
      <Tiles list={[
        ["Оплачено за 30 дней", total(paid), "до комиссии Tribute"],
        ["Активные подписки", by("on") + by("soon"), "продлятся сами"],
        ["Новых за 30 дней", paid.filter((p) => p.kind === "new").length, `продлений: ${paid.filter((p) => p.kind === "renewed").length}`],
        ["Сейчас в чате", known ? people.filter((x) => inChat(x.user)).length : "–", known ? `из ${people.length} купивших` : "не удалось проверить"],
      ]} />
      <Chips value={only} set={setOnly} list={[["all", "Все"], ["on", "Активные"], ["soon", "Скоро продление"], ["off", "Отменили"], ["over", "Закончились"], ["left", "Не в чате"], ["history", "История"]]} />
      <input className="mn-find" type="search" aria-label="Поиск оплаты" placeholder="Имя или @username" value={find} onChange={(e) => setFind(e.target.value)} />
      {only === "history" ? (
        <Table heads={["Кто", "Что произошло", "Срок", ">Сумма", "Когда"]} empty="Оплат пока нет" rows={rows.map((p) => ({
          key: p.id, open: open(p), cells: [<Buyer key="b" p={p} />, <span key="k">{KIND[p.kind]}{several && <small>{p.subscription}</small>}</span>, term(p), p.kind === "cancelled" ? "–" : <b key="s">{money(p.amount, p.currency)}</b>, <span key="d">{when(p.at)}</span>],
        }))} />
      ) : (
        <Table heads={["Кто", "Тариф", "Оплатил", "Следующая оплата", ">Оплачено всего", "В чате", "Подписка"]} empty={list.length ? "Никого не нашли" : "Оплат пока нет"} rows={shown.map((x) => {
          const [tone, name] = BADGE[statusOf(x.now, now)], here = inChat(x.user);
          return { key: x.user, open: open(x.now), cells: [
            <Buyer key="b" p={x.now} />, term(x.now), <Paid key="d" p={x.paid} />, <Next key="n" p={x.now} now={now} />,
            <b key="s">{total(x.all)}</b>, here === undefined ? <small key="c">не проверено</small> : <span key="c" className={`mn-badge ${here ? "ok" : "bad"}`}>{here ? "да" : "нет"}</span>, <span key="k" className={`mn-badge ${tone}`}>{name}</span>,
          ] };
        })} />
      )}
    </>
  );
}
