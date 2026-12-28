"use client";
import { useState } from "react";
import type { Payment, PaymentsState } from "@/lib/community";
import { useCommunityData } from "@/lib/community-client";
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

type Status = "on" | "soon" | "off" | "over";
// Доступ до конца оплаченного срока; отмена значит, что подписка больше не продлится
const statusOf = (p: Payment, now: number): Status => {
  const left = p.until ? Date.parse(p.until) - now : Infinity;
  return left <= 0 ? "over" : p.kind === "cancelled" ? "off" : left < SOON * DAY ? "soon" : "on";
};
const BADGE: Record<Status, [string, string]> = { on: ["ok", "активна"], soon: ["warn", "скоро продление"], off: ["warn", "отменена"], over: ["bad", "закончилась"] };
const Buyer = ({ p }: { p: Payment }) => <span><b>{p.name || (p.username ? "@" + p.username : "ID " + p.user)}</b><small>{p.name ? (p.username ? "@" + p.username : "") : "без анкеты"}</small></span>;

type Only = "all" | Status | "history";
export function PaymentsPage() {
  const { push } = useApp();
  const { data, failed, load } = useCommunityData<PaymentsState>("payments");
  const [only, setOnly] = useState<Only>("all"), [find, setFind] = useState("");
  const [now] = useState(() => Date.now());
  if (!data) return <><Head title="Оплаты" note="Подписки из Tribute" /><section className="m-panel">{failed ? <>Оплаты не загрузились. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;
  const list = data.list, paid = list.filter((p) => p.kind !== "cancelled" && now - Date.parse(p.at) < 30 * DAY);
  // У каждого человека важно последнее событие по каждой подписке
  const people = [...new Map([...list].reverse().map((p) => [`${p.user} ${p.subscription}`, p])).values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const by = (s: Status) => people.filter((p) => statusOf(p, now) === s).length;
  const seek = (p: Payment) => `${p.name} ${p.username} ${p.user}`.toLowerCase().includes(find.trim().toLowerCase().replace(/^@/, ""));
  const several = new Set(list.map((p) => p.subscription)).size > 1;
  const open = (p: Payment) => (p.member ? () => push({ type: "admin", member: p.member! }) : undefined);
  const rows = only === "history" ? list.filter(seek) : people.filter((p) => seek(p) && (only === "all" || statusOf(p, now) === only));
  return (
    <>
      <Head title="Оплаты" note="Подписка Mentor Community из Tribute. Другие продукты сюда не попадают" />
      {!data.connected && <section className="m-panel"><h2>Tribute ещё не подключён</h2><small>Оплаты начнут появляться здесь после подключения ключа. Прошлые оплаты Tribute не передаёт.</small></section>}
      <Tiles list={[
        ["Оплачено за 30 дней", total(paid), "до комиссии Tribute"],
        ["Активные подписки", by("on") + by("soon"), "продлятся сами"],
        ["Новых за 30 дней", paid.filter((p) => p.kind === "new").length, `продлений: ${paid.filter((p) => p.kind === "renewed").length}`],
        ["Отменили", by("off"), "доступ ещё не закончился"],
      ]} />
      <Chips value={only} set={setOnly} list={[["all", "Все"], ["on", "Активные"], ["soon", "Скоро продление"], ["off", "Отменили"], ["over", "Закончились"], ["history", "История"]]} />
      <input className="mn-find" type="search" aria-label="Поиск оплаты" placeholder="Имя или @username" value={find} onChange={(e) => setFind(e.target.value)} />
      {only === "history" ? (
        <Table heads={["Кто", "Что произошло", "Срок", ">Сумма", "Когда"]} empty="Оплат пока нет" rows={rows.map((p) => ({
          key: p.id, open: open(p), cells: [<Buyer key="b" p={p} />, <span key="k">{KIND[p.kind]}{several && <small>{p.subscription}</small>}</span>, term(p), p.kind === "cancelled" ? "–" : <b key="s">{money(p.amount, p.currency)}</b>, <small key="d">{day(p.at)}</small>],
        }))} />
      ) : (
        <Table heads={["Кто", "Тариф", ">Оплачено всего", "Доступ до", "Подписка"]} empty={list.length ? "Никого не нашли" : "Оплат пока нет"} rows={rows.map((p) => {
          const [tone, name] = BADGE[statusOf(p, now)];
          return { key: p.id, open: open(p), cells: [
            <Buyer key="b" p={p} />, <span key="t">{term(p)}{several && <small>{p.subscription}</small>}</span>,
            <b key="s">{total(list.filter((x) => x.user === p.user && x.subscription === p.subscription))}</b>, p.until ? day(p.until) : "без срока", <span key="k" className={`mn-badge ${tone}`}>{name}</span>,
          ] };
        })} />
      )}
    </>
  );
}
