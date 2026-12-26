"use client";

import { useState } from "react";
import { openLink } from "@/lib/client";
import { CHAT_LINKS, CHATS, MONTH_GIFTS, PLAN_FROM_HOUR, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, SPRINT_XP, STREAK_DAYS, TOP_GIFT, type ChatLinks } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { NOTE_MIN, XP } from "@/lib/gamification";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";

const PARTS: [string, string][] = [
  ["Одна тема на месяц", "Девять тем за год. У каждой свои материалы, практики и пейзаж, который светлеет с каждой практикой."],
  ["Материалы", "Уроки идут прямо в приложении. Урок засчитывается сам, когда вы посмотрели его целиком."],
  ["Польза из чата", "В разделе «Материалы» каждый может поделиться находкой: мыслью, советом или ссылкой."],
  ["Цель месяца", "Запишите её на главной и разложите на задачи по неделям. Отмечайте сделанное и смотрите, как движетесь."],
  ["Спринты", `21 день к одной цели: план с ${PLAN_FROM_HOUR}:00 до ${PLAN_UNTIL_HOUR}:00, отчёт с ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00 по Москве.`],
  ["Общие созвоны", "В календаре отмечены красным. Вопрос можно оставить заранее, прямо под датой созвона."],
  ["Наши компетенции", "Список участников с тем, чем каждый может помочь. Из карточки можно перейти в Telegram человека."],
];
const ACTIVITY: [string, string, number][] = [
  ["Урок пройден", "Видео посмотрели целиком. У файла и текста нужно записать главную мысль", XP.lesson],
  ["Главная мысль урока", `Своими словами, от ${NOTE_MIN} знаков. Одинаковые заметки считаются один раз`, XP.note],
  ["Статья прочитана", "Отметка в конце статьи", XP.article],
  ["Курс пройден целиком", "Добавляется к баллам за уроки", XP.course],
];
const SPRINT: [string, string, number][] = [
  ["План на день", `С ${PLAN_FROM_HOUR}:00 до ${PLAN_UNTIL_HOUR}:00`, SPRINT_XP.plan],
  ["Отчёт за день", `С ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00`, SPRINT_XP.report],
  ["Все пункты плана сделаны", `Сделана часть: +${SPRINT_XP.part}`, SPRINT_XP.done],
  [`${STREAK_DAYS} полных дня подряд`, "План и отчёт вовремя", SPRINT_XP.streak],
  ["Цель спринта достигнута", "Отмечаете в конце трёх недель", SPRINT_XP.goal],
];

function Points({ title, note, list, end }: { title: string; note: string; list: [string, string, number][]; end: string }) {
  return (
    <section className={m("panel facts")} style={{ paddingTop: 18 }}>
      <h2>{title}</h2><small style={{ fontSize: 14, marginTop: 3 }}>{note}</small>
      {list.map(([t, d, n]) => <div key={t} className={m("bar")}><span><b>{t}</b><small>{d}</small></span><strong style={{ flex: "none", fontSize: 20, fontWeight: 600 }}>+{n}</strong></div>)}
      <small style={{ fontSize: 14 }}>{end}</small>
    </section>
  );
}

function LinkForm({ name, title, start, send }: { name: string; title: string; start: string; send: (b: unknown) => Promise<void> }) {
  const [url, setUrl] = useState(start), [note, setNote] = useState("");
  const save = () => send({ name, url }).then(() => setNote("Сохранено"), (e) => setNote(errorText(e)));
  return (
    <div style={{ padding: "0 0 12px" }}>
      <label className={m("f")}>{title}: ссылка
        <input value={url} inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="https://t.me/…" onChange={(e) => { setUrl(e.target.value); setNote(""); }} />
      </label>
      {url.trim() !== start && <button className={m("pill")} style={{ marginTop: 8 }} onClick={save}>Сохранить ссылку</button>}
      {note && <small role="status" style={{ marginTop: 6 }}>{note}</small>}
    </div>
  );
}

export function AboutView() {
  const { pop, admin } = useApp();
  const { data, send } = useCommunityData<ChatLinks>("chats");
  const [edit, setEdit] = useState(false);
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Как устроено<b>комьюнити</b></h1>
      <div className={m("chats")}>
        {CHATS.map((c) => (
          <button key={c.key} disabled={!data?.[c.key]} onClick={() => openLink(data![c.key])}>
            <Ico n="chat" size={24} /><span><b>{c.title}</b><small>{data && !data[c.key] ? "Скоро откроется" : c.note}</small></span><i>Перейти</i>
          </button>
        ))}
      </div>
      {admin && data && (edit ? (
        <section className={m("panel")}>{CHAT_LINKS.map((c) => <LinkForm key={c.key + (data[c.key] || "")} name={c.key} title={c.title} start={data[c.key] || ""} send={send} />)}<button className={m("link")} onClick={() => setEdit(false)}>Готово</button></section>
      ) : <button className={m("link")} onClick={() => setEdit(true)}>Изменить ссылки, видите только вы</button>)}
      <Points title="Баллы активности" note="Из них складывается рейтинг месяца" list={ACTIVITY}
        end={`Каждый месяц счёт начинается с нуля, общий сохраняется. ${MONTH_GIFTS.map((g) => `От ${g.from} баллов: ${g.title.toLowerCase()}`).join(". ")}. Первые ${TOP_GIFT.places} места: ${TOP_GIFT.title.toLowerCase()}.`} />
      <Points title="Баллы спринта" note="Отдельный рейтинг, в активность не входят" list={SPRINT} end="Не заполнили вовремя: баллов за это нет, но и старые не сгорают." />
      <section className={m("panel facts")}>
        {PARTS.map(([t, d]) => <div key={t}><b>{t}</b><small style={{ fontSize: 14, marginTop: 3 }}>{d}</small></div>)}
      </section>
    </main>
  );
}
