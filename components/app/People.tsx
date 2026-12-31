"use client";

import { useState } from "react";
import { haptic, openLink } from "@/lib/client";
import { SPHERES, STATUS } from "@/lib/community";
import { useApp } from "./ctx";
import { IconTelegram } from "./icons";
import { Avatar, BackButton, Dots, Ico, m } from "./dawn";

const telegramOf = (username: string) => `https://t.me/${encodeURIComponent(username)}`;

export function People() {
  const { community, push } = useApp();
  const { people, peopleFailed, loadPeople } = community;
  const [query, setQuery] = useState("");
  const [sphere, setSphere] = useState("Все");

  const words = query.trim().toLowerCase().split(/\s+/);
  const found = (people || []).map((p, i) => ({ p, i })).filter(({ p }) => {
    const text = [p.name, p.job, p.city, p.project, p.question, p.help, p.exp, ...p.spheres].join(" ").toLowerCase();
    return (sphere === "Все" || p.spheres.includes(sphere)) && words.every((w) => text.includes(w));
  });

  return (
    <main className={m("view")}>
      <h1 className={m("big")} style={{ fontSize: 36 }}>Наши<b>компетенции</b></h1>
      <label className={m("search")}>
        <Ico n="find" size={20} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="С чем нужна помощь?" aria-label="С чем нужна помощь" autoComplete="off" />
      </label>
      <div className={m("row")}>
        {["Все", ...SPHERES].map((s) => (
          <button key={s} className={m("pill")} aria-pressed={s === sphere} onClick={() => { haptic("select"); setSphere(s); }}>{s}</button>
        ))}
      </div>
      {!people && !peopleFailed && <p className={m("panel")}>Загружаем участников…</p>}
      {!people && peopleFailed && (
        <section className={m("panel")}><h2>Список не загрузился</h2><button className={m("link")} onClick={loadPeople}>Попробовать ещё раз</button></section>
      )}
      {found.map(({ p, i }) => {
        const chat = !!p.username && !p.mine, more = () => push({ type: "person", id: p.id });
        return (
          <section key={p.id} className={m("panel person")}>
            {/* Нажатие на человека ведёт сразу в его Telegram. Скрыл его или не задал: открываем карточку */}
            <button className={m("open")} onClick={() => (chat ? openLink(telegramOf(p.username)) : more())}>
              <h2>{p.question}</h2>
              <span className={m("who")}>
                <Avatar name={p.name} photo={p.photo} i={i} />
                <span><b>{p.name}{p.mine && " (вы)"}</b><small>{p.job}</small>{chat && <small className={m("tg")}><IconTelegram size={15} />@{p.username}</small>}</span>
                <Dots level={p.level} />
              </span>
            </button>
            {chat && <button className={m("pill")} onClick={more}>Чем может помочь</button>}
          </section>
        );
      })}
      {people && !found.length && (
        <section className={m("panel")}><h2>Пока никто не указал такую тему</h2><small style={{ marginTop: 4 }}>Задайте вопрос в ветке «Нетворкинг»</small></section>
      )}
    </main>
  );
}

const say = (a: string[]) => a.map((x, k) => (k ? x.toLowerCase() : x)).join(", ");

export function PersonView({ id }: { id: number }) {
  const { community, pop, editProfile } = useApp();
  const i = (community.people || []).findIndex((p) => p.id === id), p = community.people?.[i];
  if (!p) return <main className={m("view")}><BackButton onClick={pop} /><section className={m("panel")}><h2>Карточки больше нет</h2></section></main>;
  const facts: [string, string][] = [
    ["Лучше всего разбираюсь в теме", p.question], ["Чем могу быть полезен", p.help], ["Опыт", p.exp],
    ["Проект", p.project], ["Сейчас ищу", say(p.seek)], ["Как помогаю", say(p.ways)],
  ];
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} label="Назад к участникам" />
      <div style={{ textAlign: "center" }}>
        <Avatar name={p.name} photo={p.photo} i={i} size="xl" />
        <h1 style={{ fontSize: 27, lineHeight: 1.25, fontWeight: 600, overflowWrap: "anywhere", paddingTop: 14 }}>{p.name}</h1>
        <p style={{ color: "var(--soft)", fontSize: 15, marginTop: 3 }}>{[p.job, p.city].filter(Boolean).join(", ")}</p>
      </div>
      <div className={m("tags")}>
        <span className={m("tag w")}>{STATUS[p.level]}</span>
        {p.now && <span className={m("tag")}>{p.now}</span>}
      </div>
      <section className={m("panel facts")}>
        {facts.filter(([, v]) => v).map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}
        {p.mine ? (
          <button className={m("main")} onClick={editProfile}>Изменить мою карточку</button>
        ) : p.username ? (
          <button className={m("main")} onClick={() => openLink(telegramOf(p.username))}>Написать в Telegram</button>
        ) : (
          <small>Участник не показывает свой Telegram. Спросите в ветке «Нетворкинг».</small>
        )}
      </section>
    </main>
  );
}
