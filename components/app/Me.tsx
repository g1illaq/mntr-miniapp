"use client";

import { useState } from "react";
import { points } from "@/lib/gamification";
import { useCommunityData } from "@/lib/community-client";
import { ACTIVE_FROM, type RatingState, CONTENT_MONTHS, currentMonth, doneIn, STATUS } from "@/lib/community";
import { useApp } from "./ctx";
import { SprintRow } from "./Sprint";
import { Avatar, Ico, m, MonthPic } from "./dawn";

const TIPS = [
  "",
  "Закройте первую практику, и вы станете участником.",
  "Чтобы стать активным, закройте все практики месяца.",
  "Эксперт помогает другим и ведёт разборы. Этот статус присваивает команда.",
  "Вы помогаете другим и ведёте разборы.",
];

const SHOWN = 3; // сколько месяцев видно, пока год не раскрыли

export function Me() {
  const { user, community, progress, stats, push, editProfile, setLibraryFilter, admin } = useApp();
  const { profile, level, done, today } = community.state;
  const [year, setYear] = useState(false);
  const cur = today.slice(0, 7), shown = currentMonth(today);
  const from = Math.max(0, Math.min(CONTENT_MONTHS.indexOf(shown), CONTENT_MONTHS.length - SHOWN));
  const own = useCommunityData<RatingState>("rating").data, mine = own?.lists.month.find((r) => r.mine);
  const notes = Object.values(progress.lessons).filter((s) => s.note?.trim()).length;
  const name = profile?.name || user.firstName || "Участник";
  const rows: [string, string, () => void][] = [
    ["Мои уроки", stats.lessonsDone ? `${stats.lessonsDone} пройдено` : "Что вы уже прошли", () => push({ type: "path" })],
    ["Избранное", progress.saved.length ? `${progress.saved.length} сохранено` : "Курсы, к которым хотите вернуться", () => { setLibraryFilter({ kind: "saved", status: "all", query: "" }); push({ type: "library" }); }],
    ["Мои заметки", notes ? `${notes} к урокам` : "Главные мысли после уроков", () => push({ type: "notes" })],
    ["Рейтинг", mine ? `${points(mine.points)} за месяц${mine.place ? `, ${mine.place} место` : ""}` : "Баллы и подарки месяца", () => push({ type: "rating" })],
  ];

  return (
      <main className={m("view home")}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 8 }}>
          <Avatar name={name} photo={user.photo} size="l" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 24, lineHeight: 1.2, fontWeight: 600, overflowWrap: "anywhere" }}>{name}</h1>
            {level > 0 && <small>{STATUS[level]}</small>}
          </div>
          {community.status === "ready" && <button className={m("pill")} onClick={editProfile}>Анкета</button>}
        </div>
        <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
          {rows.map(([t, d, go]) => (
            <button key={t} className={m("item")} onClick={go}><span><b>{t}</b><small>{d}</small></span><Ico n="next" size={20} /></button>
          ))}
          <SprintRow />
          {admin && <button className={m("item")} onClick={() => push({ type: "admin" })}><span><b>Админка</b><small>Видит только команда</small></span><Ico n="next" size={20} /></button>}
        </section>
        <section className={m("panel")} style={{ padding: "18px 14px 10px" }}>
          <h2 style={{ padding: "0 4px" }}>Мой год</h2>
          {level > 0 && <p style={{ fontSize: 14, color: "var(--soft)", padding: "4px 4px 0" }}>{TIPS[level]}</p>}
          <div className={m("year")}>
            {(year ? CONTENT_MONTHS : CONTENT_MONTHS.slice(from, from + SHOWN)).map((x) => (
              <MonthPic key={x.id} month={x} look={x === shown ? "cur" : x.id > cur ? "shut" : ""}
                mark={(own?.mine[x.id] || 0) >= ACTIVE_FROM}
                note={x.id <= cur && x.practices.length ? `${doneIn(done, x).length} из ${x.practices.length}` : undefined} />
            ))}
          </div>
          <button className={m("link")} style={{ marginTop: 4 }} onClick={() => setYear(!year)} aria-expanded={year}>{year ? "Свернуть" : "Весь год"}</button>
        </section>
        {profile && <button className={m("link")} onClick={() => push({ type: "remove" })}>Удалить мою карточку</button>}
      </main>
  );
}

export function RemoveView() {
  const { pop, removeProfile } = useApp();
  return (
    <main className={m("view")}>
      <div className={m("grow")} />
      <section className={m("panel")}>
        <h2>Удалить карточку?</h2>
        <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>
          Анкета, отметки практик, записи спринта, вопросы к созвонам, записи в «Пользе из чата» и статус удалятся насовсем. Вернуться можно, заполнив анкету заново.
        </p>
        <button className={m("main")} onClick={removeProfile}>Удалить насовсем</button>
        <button className={m("link")} onClick={pop}>Оставить</button>
      </section>
    </main>
  );
}
