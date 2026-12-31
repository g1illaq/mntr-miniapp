"use client";

import { useState } from "react";
import { openLink } from "@/lib/client";
import { CAPS, CHAT_LINKS, CHATS, currentMonth, MANAGER, PLAN_FROM_HOUR, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, QUESTION, TIP, type ChatLinks } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { LoadFailed } from "./Rating";
import { Books, Gifts, PointRules } from "./Points";

// Число или короткое слово впереди, чтобы список читался взглядом
const PARTS: [string, string, string][] = [
  ["9", "тем за год", "У каждой свои материалы и практики."],
  ["100%", "видео досмотрено", "Урок засчитается сам. К файлу или тексту запишите главную мысль."],
  ["1", "цель на месяц", "Запишите её на главной и разложите на задачи по неделям."],
  ["21", "день спринта", `План с ${PLAN_FROM_HOUR}:00 до ${PLAN_UNTIL_HOUR}:00, отчёт с ${REPORT_FROM_HOUR}:00 до ${REPORT_UNTIL_HOUR}:00 по Москве.`],
  [`${QUESTION.each}`, "вопросов к созвону", "Оставьте их заранее в календаре. Созвоны отмечены красным."],
  [`${TIP.day}`, "находок в день", "Делитесь мыслями и ссылками в разделе «Польза из чата»."],
];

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

function Chats({ data, failed = false }: { data: ChatLinks | null; failed?: boolean }) {
  return (
    <div className={m("chats")}>
      {!failed && CHATS.map((c) => (
        <button key={c.key} disabled={!data?.[c.key]} onClick={() => openLink(data![c.key])}>
          <Ico n="chat" size={24} /><span><b>{c.title}</b><small>{data && !data[c.key] ? "Скоро откроется" : c.note}</small></span><i>Перейти</i>
        </button>
      ))}
      <button onClick={() => openLink(`https://t.me/${MANAGER}`)}>
        <Ico n="me" size={24} /><span><b>Менеджер комьюнити</b><small>@{MANAGER}, поможет с любым вопросом</small></span><i>Написать</i>
      </button>
    </div>
  );
}

// Чаты отдельным экраном: сюда ведёт кнопка на главной
export function ChatsView() {
  const { pop } = useApp();
  const { data, failed, load } = useCommunityData<ChatLinks>("chats");
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Чаты<b>комьюнити</b></h1>
      {failed && !data && <LoadFailed onRetry={load} />}
      <Chats data={data} failed={failed && !data} />
    </main>
  );
}

export function AboutView() {
  const { pop, admin, community } = useApp();
  const { data, send } = useCommunityData<ChatLinks>("chats");
  const [edit, setEdit] = useState(false);
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Как устроено<b>комьюнити</b></h1>
      <Chats data={data} />
      {admin && data && (edit ? (
        <section className={m("panel")}>{CHAT_LINKS.map((c) => <LinkForm key={c.key + (data[c.key] || "")} name={c.key} title={c.title} start={data[c.key] || ""} send={send} />)}<button className={m("link")} onClick={() => setEdit(false)}>Готово</button></section>
      ) : <button className={m("link")} onClick={() => setEdit(true)}>Изменить ссылки, видите только вы</button>)}
      <section className={m("panel")}>
        <h2>За что баллы</h2>
        <PointRules />
        <p className={m("rule")}>За обычный месяц до <b>100</b>, спринт добавляет до <b>{CAPS.sprint}</b>. Каждый месяц баллы <b>обновляются</b>, поэтому шанс есть у всех. Баллы за всё время <b>сохраняются</b>.</p>
      </section>
      <section className={m("panel")}>
        <h2>Что дают баллы</h2>
        <Gifts />
      </section>
      <section className={m("panel")}>
        <h2>3 книги каждый месяц</h2>
        <Books month={currentMonth(community.state.today).id} />
      </section>
      <section className={m("panel")}>
        <h2>Время спринта</h2>
        <div className={m("gifts")}>
          <div><strong>{PLAN_FROM_HOUR}:00–{PLAN_UNTIL_HOUR}:00</strong><span>План на день</span></div>
          <div><strong>{REPORT_FROM_HOUR}:00–{REPORT_UNTIL_HOUR}:00</strong><span>Отчёт за день</span></div>
        </div>
        <p className={m("rule")}>Опоздали? <b>0 баллов</b> за этот блок, прежние <b>не сгорают</b>. Время московское, баллы спринта идут в <b>рейтинг месяца</b>.</p>
      </section>
      <section className={m("panel")}>
        <h2>Что здесь есть</h2>
        <div className={m("parts")}>{PARTS.map(([n, t, d]) => <div key={t}><strong>{n}</strong><span><b>{t}</b><small>{d}</small></span></div>)}</div>
      </section>
    </main>
  );
}
