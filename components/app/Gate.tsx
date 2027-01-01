"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, haptic, openLink, storageGet, storageSet, tgApp } from "@/lib/client";
import { APP_LINK, JOIN_LINK, MANAGER, TARIFFS, TOPICS, WORKSHOP } from "@/lib/community";
import { PAY_PAUSE } from "@/lib/open";
import { Backdrop, Ico, m } from "./dawn";

const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;

// Экраны самого приложения с данными для примера. Поменялся экран: переснять картинку в public/dawn
const SHOTS: [file: string, big: string, title: string, note: string][] = [
  ["home", "1", "цель на месяц", "И понятные задачи на каждую неделю."],
  ["topics", String(TOPICS.length), "тем для роста", "Soft Skills, финансы, ИИ, профессии, Коран. Темы пополняются."],
  ["lessons", "Видео", "и материалы к урокам", "Смотрите в своём темпе, прогресс сохранится."],
  ["lesson", "Суть", "каждого урока", "Видео, тайм-коды и главное в списке."],
  ["goal", "4", "недели, один план", "Видно, что сделано и что дальше."],
  ["sprint", "21", "день спринта", "Утром план, вечером отчёт. Лучшим подарки."],
  ["calendar", "1", "созвон каждый месяц", "Вопросы, ответы и советы от Ахмада."],
  ["people", "Свои", "люди рядом", "Найдите того, кто поможет с вашей задачей."],
  ["rating", "Рейтинг", "и подарки", "Баллы за уроки и заметки, подарки лучшим."],
  ["chats", "2", "чата для общения", "Общий и женский, связь с менеджером рядом."],
  ["tips", "Опыт", "участников", "Советы и находки, которыми делятся в чате."],
  ["me", "Ваш", "личный раздел", "Статус, баллы и ваш год по месяцам."],
];
const MORE = ["Общий чат", "Женский чат", "Рейтинг и подарки", "Бонусы от партнёров"];

export function Gate({ reason, enter }: { reason: "denied" | "offer" | "preview" | "outside" | "closed" | "offline" | "stale"; enter: () => void }) {
  return reason === "offer" || reason === "preview" ? <Offer enter={reason === "preview" ? enter : undefined} /> : (
    <div className="app">
      <Backdrop src="peak-2" />
      <main className={m("view bare")}>
        <h1 className={m("big")} style={{ fontSize: 42 }}>Mentor<b>Community</b></h1>
        <div className={m("grow")} />
        <section className={m("panel")}>
          {reason === "offline" ? <Offline /> : reason === "stale" ? <><h2>Откройте приложение заново</h2><p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 0" }}>Закройте это окно и нажмите кнопку в боте ещё раз. Ваши баллы и уроки <b>на месте</b>.</p></> : reason === "closed" ? <><h2>Приложение пока закрыто</h2><p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 0" }}>Скоро мы его откроем.</p></> : reason === "denied" ? <>
            <h2>Это пространство участников</h2>
            <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>Уроки, практики и компетенции Mentor Community доступны по подписке. {PAY_PAUSE ? `${PAY_PAUSE}.` : "Оформите её, и приложение откроется."}</p>
            {!PAY_PAUSE && <button className={m("main")} onClick={() => openLink(JOIN_LINK)}>Оформить подписку</button>}
            <button className={m("link")} onClick={() => location.reload()}>Я уже участник, проверить снова</button>
          </> : <>
            <h2>Откройте приложение в Telegram</h2>
            <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>Прогресс и доступ к урокам привязаны к вашему Telegram-аккаунту, поэтому приложение работает внутри Telegram.</p>
            <a className={m("main")} href={APP_LINK}>Открыть в Telegram</a>
          </>}
        </section>
      </main>
    </div>
  );
}

// Сервер или интернет не ответили. Пробуем сами каждые 10 секунд и сразу, как вернулась связь
function Offline() {
  useEffect(() => {
    let live = true;
    const check = () => { if (!document.hidden) fetch("/api/community/access", { headers: { "x-telegram-init-data": tgApp()?.initData || "" } }).then((r) => { if (live && r.status < 500) location.reload(); }).catch(() => {}); };
    const timer = setInterval(check, 10_000);
    window.addEventListener("online", check);
    return () => { live = false; clearInterval(timer); window.removeEventListener("online", check); };
  }, []);
  return <>
    <h2>Нет связи с приложением</h2>
    <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>Проверьте интернет. Если включён VPN, <b>выключите его</b>, а если выключен, <b>включите</b>. Приложение откроется само, как только появится связь.</p>
    <button className={m("main")} onClick={() => location.reload()}>Попробовать сейчас</button>
  </>;
}

function Shots() {
  const row = useRef<HTMLDivElement>(null), [at, setAt] = useState(0);
  const scroll = () => {
    const el = row.current!, x = el.getBoundingClientRect().left + el.clientWidth / 2;
    const gaps = [...el.children].map((c) => { const r = c.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - x); });
    setAt(gaps.indexOf(Math.min(...gaps)));
  };
  const go = (i: number) => { haptic("select"); row.current?.children[i]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); };
  return (
    <section aria-labelledby="inside">
      <h2 id="inside" className={m("peek")}>Посмотрите, как приложение устроено внутри</h2>
      <div className={m("shots")} ref={row} onScroll={scroll} tabIndex={0}>
        {SHOTS.map(([file, big, title, note], i) => (
          <figure key={file} className={at === i ? m("on") : undefined}>
            <figcaption><strong>{big}</strong><b>{title}</b><small>{note}</small></figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/dawn/app-${file}.webp`} alt={`Экран приложения: ${title}`} width={585} height={1266} loading={i < 2 ? "eager" : "lazy"} />
          </figure>
        ))}
      </div>
      <div className={m("turn")}>
        <button className={m("round")} aria-label="Предыдущий экран" disabled={!at} onClick={() => go(at - 1)}><Ico n="back" size={20} /></button>
        <span aria-live="polite"><b>{at + 1}</b> из {SHOTS.length}<small>данные для примера</small></span>
        <button className={m("round")} aria-label="Следующий экран" disabled={at === SHOTS.length - 1} onClick={() => go(at + 1)}><Ico n="next" size={20} /></button>
      </div>
    </section>
  );
}

// Пришёл ли человек по ссылке воркшопа. Помним неделю: в следующий раз он может открыть приложение кнопкой без этой пометки
function isWorkshop(): boolean {
  if (new URLSearchParams(location.search).has("workshop")) { storageSet("mntr:workshop", Date.now()); return true; }
  return Date.now() - storageGet("mntr:workshop", 0) < 7 * 864e5;
}

// Витрина для тех, у кого нет подписки: что внутри, тариф, оплата в Tribute. Доступ открывает оплата подписки или участие в закрытом канале
// enter есть только у команды до открытия: доступ уже есть, и «Проверить доступ» сразу впускает внутрь
function Offer({ enter }: { enter?: () => void }) {
  const [pick, setPick] = useState<number>(1), [paying, setPaying] = useState(false), [note, setNote] = useState(""), [workshop] = useState(isWorkshop);
  const me = tgApp()?.initDataUnsafe?.user; // у кого нет @username, доступ выдают по номеру
  const busy = useRef(false), tariff = TARIFFS[pick];
  const check = useCallback(async (asked: boolean) => {
    if (enter) return enter();
    if (busy.current) return;
    busy.current = true;
    if (asked) setNote("Проверяем доступ…");
    try {
      const r = await api("/api/community/access"), d = await r.json();
      if (r.ok || d.error === "closed") return location.reload();
      if (asked) setNote(d.error === "member" ? "Пока не видим оплату. Обычно она приходит за минуту. Если вы уже оплатили, проверьте ещё раз или напишите менеджеру." : "Не получилось проверить. Попробуйте ещё раз.");
    } catch { if (asked) setNote("Не получилось проверить. Проверьте интернет и попробуйте ещё раз."); }
    busy.current = false;
  }, [enter]);
  // Вернулся из Tribute: проверяем сами, ничего нажимать не нужно
  useEffect(() => {
    if (!paying || enter) return;
    const seen = () => { if (!document.hidden) void check(false); };
    const timer = setInterval(seen, 6000);
    document.addEventListener("visibilitychange", seen);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", seen); };
  }, [paying, check, enter]);
  const pay = () => { haptic(); setPaying(true); setNote(""); if (!enter) void api("/api/community/step", { method: "POST", body: JSON.stringify({ step: "pay" }), keepalive: true }).catch(() => {}); openLink(workshop ? WORKSHOP.link : JOIN_LINK); };
  return (
    <div className="app">
      <Backdrop src="peak-2" />
      <main className={m("view bare offer")}>
        <header>
          <h1 className={m("big")} style={{ fontSize: 42 }}>Mentor<b>Community</b></h1>
          <p>Сообщество, где личный и профессиональный рост идёт <b>системно</b>.</p>
          {workshop && <p className={m("rule")}>Участникам воркшопа первые <b>{WORKSHOP.days} дней бесплатно</b></p>}
          <button className={m("main")} onClick={() => document.getElementById("tariff")?.scrollIntoView({ behavior: "smooth" })}>{PAY_PAUSE ? "Посмотреть тарифы" : "Выбрать тариф"}</button>
        </header>
        <Shots />
        <section className={m("panel")}>
          <h2>Внутри</h2>
          <div className={m("inside")}>{MORE.map((x) => <span key={x}><Ico n="ok" size={16} />{x}</span>)}</div>
        </section>
        <section className={m("panel")}>
          <h2 id="tariff">{PAY_PAUSE ? "Тарифы" : "Выберите тариф"}</h2>
          <div className={m("tariffs")} role="radiogroup" aria-labelledby="tariff">
            {TARIFFS.map((t, i) => (
              <button key={t.period} role="radio" aria-checked={pick === i} onClick={() => { haptic("select"); setPick(i); }}>
                <span><b>{t.title}</b></span>
                <span><strong>{rub(t.price)}</strong>{t.months > 1 && <small>выгода {rub(TARIFFS[0].price * t.months - t.price)}</small>}</span>
              </button>
            ))}
          </div>
          {PAY_PAUSE ? <p className={m("rule")} style={{ fontSize: 17 }}><b>{PAY_PAUSE}</b></p> : <>
          <button className={m("main")} onClick={pay}>{workshop ? `Начать ${WORKSHOP.days} дней бесплатно` : `Оплатить ${rub(tariff.price)}`}</button>
          {workshop ? <p className={m("rule")}>В Tribute выберите срок <b>{tariff.title}</b> и привяжите карту. Первые <b>{WORKSHOP.days} дней бесплатно</b>, потом спишется <b>{rub(tariff.price)}</b>. Отменить можно в Tribute до конца бесплатного периода. Приложение <b>откроется само</b>.</p> :
          <p className={m("rule")}>Оплата проходит в Tribute. Там выберите срок <b>{tariff.title}</b>, оплатите и вернитесь сюда. Приложение <b>откроется само</b>, а бот пришлёт поздравление.</p>}
          </>}
        </section>
        {note && <p className={m("panel")} role="status">{note}</p>}
        <button className={m("link")} onClick={() => check(true)}>{paying ? "Уже оплатили? Проверить доступ" : "Уже есть подписка? Проверить доступ"}</button>
        <button className={m("link")} onClick={() => openLink(`https://t.me/${MANAGER}`)}>Задать вопрос менеджеру</button>
        {me?.id && !me.username && <small style={{ textAlign: "center", color: "var(--soft)" }}>Ваш ID для менеджера: <b style={{ userSelect: "all" }}>{me.id}</b></small>}
      </main>
    </div>
  );
}
