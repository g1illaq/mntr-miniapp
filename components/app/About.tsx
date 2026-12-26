"use client";

import { useState } from "react";
import { openLink } from "@/lib/client";
import { CHATS, PLAN_FROM_HOUR, REPORT_FROM_HOUR, type ChatLinks } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { XP } from "@/lib/gamification";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";

const PARTS: [string, string][] = [
  ["Одна тема на месяц", "Девять тем за год. У каждой свои материалы, практики и пейзаж, который светлеет с каждой практикой."],
  ["Материалы", `Уроки идут прямо в приложении. Досмотрите до конца, и урок засчитается сам. За урок ${XP.lesson} баллов, за заметку к нему ещё ${XP.note}.`],
  ["Рейтинг", "Баллы складываются в рейтинг месяца. Самых активных ждут подарки."],
  ["Спринты", `21 день к одной цели: план в ${PLAN_FROM_HOUR}:00, отчёт в ${REPORT_FROM_HOUR}:00 и отдельный рейтинг.`],
  ["Общие созвоны", "В календаре отмечены красным. Вопрос можно оставить заранее, прямо под датой созвона."],
  ["Наши компетенции", "Список участников с тем, чем каждый может помочь. Из карточки можно перейти в Telegram человека."],
];

function LinkForm({ name, start, send }: { name: string; start: string; send: (b: unknown) => Promise<void> }) {
  const [url, setUrl] = useState(start), [note, setNote] = useState("");
  const save = () => send({ name, url }).then(() => setNote("Сохранено"), (e) => setNote(errorText(e)));
  return (
    <div style={{ padding: "0 0 12px" }}>
      <label className={m("f")}>Ссылка на чат, это поле видите только вы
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
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Как устроено<b>комьюнити</b></h1>
      <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
        {CHATS.map((c) => (
          <div key={c.key}>
            <button className={m("item")} disabled={!data?.[c.key]} onClick={() => openLink(data![c.key])}>
              <span><b>{c.title}</b><small>{data && !data[c.key] ? "Ссылка скоро появится" : c.note}</small></span><Ico n="chat" size={22} />
            </button>
            {admin && data && <LinkForm key={data[c.key] || ""} name={c.key} start={data[c.key] || ""} send={send} />}
          </div>
        ))}
      </section>
      <section className={m("panel facts")}>
        {PARTS.map(([t, d]) => <div key={t}><b>{t}</b><small style={{ fontSize: 14, marginTop: 3 }}>{d}</small></div>)}
      </section>
    </main>
  );
}
