"use client";

import { useState } from "react";
import { openLink } from "@/lib/client";
import { points } from "@/lib/gamification";
import { useCommunityData } from "@/lib/community-client";
import { ACTIVE_FROM, type RatingState, CONTENT_MONTHS, currentMonth, doneIn, STATUS } from "@/lib/community";
import { useApp } from "./ctx";
import { Avatar, BackButton, Ico, m, MonthPic } from "./dawn";

const CHANNEL_LINK = "https://t.me/c/3555330551";
const NODES = [[8, 72], [109, 54], [210, 34], [309, 10]];
const TRACK = ["M8 72C60 72 70 54 109 54", "S170 36 210 34", "S270 10 309 10"];
const TIPS = [
  "",
  "Закройте первую практику, и вы станете участником.",
  "Чтобы стать активным, закройте все практики месяца.",
  "Эксперт помогает другим и ведёт разборы. Этот статус присваивает команда.",
  "Вы помогаете другим и ведёте разборы.",
];

function StatusCard({ level }: { level: number }) {
  return (
    <section className={m("panel")}>
      <div className={m("bar")}><h2>{STATUS[level]}</h2><small>Статус в комьюнити</small></div>
      <svg width="100%" viewBox="0 0 318 84" fill="none" style={{ marginTop: 6 }} aria-hidden>
        <path d={TRACK.join("")} stroke="#fff" strokeOpacity={0.32} strokeWidth={2} />
        {level > 1 && <path d={TRACK.slice(0, level - 1).join("")} stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />}
        {NODES.map(([x, y], i) => (
          <g key={x}>
            {i + 1 === level && <circle cx={x} cy={y} r={9} fill="#fff" fillOpacity={0.25} />}
            <circle cx={x} cy={y} r={5} fill={i < level ? "#fff" : "#244C9E"} stroke="#fff" strokeWidth={1.6} />
          </g>
        ))}
      </svg>
      <div className={m("bar")} style={{ fontSize: 12, fontWeight: 600, gap: 4, marginTop: 6 }}>
        {STATUS.slice(1).map((x, i) => <span key={x} style={{ color: i < level ? "#fff" : "var(--soft)" }}>{x}</span>)}
      </div>
      <p style={{ fontSize: 14, marginTop: 12 }}>{TIPS[level]}</p>
    </section>
  );
}

export function Me() {
  const { user, community, push, editProfile, admin } = useApp();
  const { profile, level, done, today } = community.state;
  const cur = today.slice(0, 7), shown = currentMonth(today);
  const rating = useCommunityData<RatingState>("rating").data;
  const own = rating?.lists.month.find((r) => r.mine);
  const name = profile?.name || user.firstName || "Участник";

  return (
      <main className={m("view")}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* Вид как в макете; по нажатию на фото открываются уроки, избранное и заметки */}
          <button onClick={() => push({ type: "mine" })} aria-label="Мои материалы" style={{ borderRadius: "50%" }}><Avatar name={name} photo={user.photo} size="l" /></button>
          <h1 style={{ flex: 1, minWidth: 0, fontSize: 24, lineHeight: 1.2, fontWeight: 600, overflowWrap: "anywhere" }}>{name}</h1>
          {community.status === "ready" && <button className={m("pill")} onClick={editProfile}>Анкета</button>}
        </div>
        <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
          <button className={m("item")} onClick={() => push({ type: "rating" })}>
            <span><b>Рейтинг активности</b><small>{own ? `${points(own.points)} за месяц${own.place ? `, ${own.place} место` : ""}` : "Баллы за уроки и заметки, подарки месяца"}</small></span><Ico n="next" size={20} />
          </button>
          <button className={m("item")} onClick={() => push({ type: "sprint" })}><span><b>Спринт</b><small>План утром, отчёт вечером, отдельный рейтинг</small></span><Ico n="next" size={20} /></button>
          {admin && <button className={m("item")} onClick={() => push({ type: "admin" })}><span><b>Админка</b><small>Загрузить видео, добавить материал, поменять тему</small></span><Ico n="next" size={20} /></button>}
        </section>
        {level > 0 && <StatusCard level={level} />}
        <section className={m("panel")} style={{ padding: "18px 14px 14px" }}>
          <h2 style={{ padding: "0 4px" }}>Мой год</h2>
          <p style={{ fontSize: 14, color: "var(--soft)", padding: "4px 4px 0" }}>Каждый месяц открывает новый пейзаж. С каждой практикой в нём светлеет.</p>
          <div className={m("year")}>
            {CONTENT_MONTHS.map((x) => (
              <MonthPic key={x.id} month={x} look={x === shown ? "cur" : x.id > cur ? "shut" : ""}
                mark={(rating?.mine[x.id] || 0) >= ACTIVE_FROM}
                note={x.id <= cur && x.practices.length ? `${doneIn(done, x).length} из ${x.practices.length}` : undefined} />
            ))}
          </div>
        </section>
        {profile && <button className={m("link")} onClick={() => push({ type: "remove" })}>Удалить мою карточку</button>}
      </main>
  );
}

export function MineView() {
  const { progress, stats, push, pop, setLibraryFilter } = useApp();
  const [about, setAbout] = useState(false);
  const notes = Object.values(progress.lessons).filter((s) => s.note?.trim()).length;
  const rows: [string, string, () => void][] = [
    ["Мои уроки", `${stats.lessonsDone} пройдено, ${points(stats.xp)}`, () => push({ type: "path" })],
    ["Вся библиотека", "Поиск и фильтры", () => { setLibraryFilter({ kind: "all", status: "all", query: "" }); push({ type: "library" }); }],
    ["Избранное", progress.saved.length ? `${progress.saved.length} сохранено` : "Курсы и статьи, к которым хотите вернуться", () => { setLibraryFilter({ kind: "saved", status: "all", query: "" }); push({ type: "library" }); }],
    ["Мои заметки", notes ? `${notes} к урокам` : "Главные мысли после уроков", () => push({ type: "notes" })],
    ["Как здесь всё устроено", "Практики, статусы, кольцо недели", () => setAbout(true)],
    ["Канал сообщества", "Обсуждения и анонсы", () => openLink(CHANNEL_LINK)],
  ];

  return (
    <>
      <main className={m("view")}>
        <BackButton onClick={pop} />
        <h1 className={m("big")}>Мои<b>материалы</b></h1>
        <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
          {rows.map(([t, d, go]) => (
            <button key={t} className={m("item")} onClick={go}><span><b>{t}</b><small>{d}</small></span><Ico n="next" size={20} /></button>
          ))}
        </section>
      </main>

      {about && (
        <>
          <div className="overlay" onClick={() => setAbout(false)} />
          <div className="sheet" role="dialog" aria-label="Как всё устроено">
            <div className="sheet-handle" />
            <h2 className="t-h2" style={{ marginBottom: 14 }}>Как здесь всё устроено</h2>
            <div style={{ display: "grid", gap: 14 }}>
              {[
                ["Практики месяца", "Каждую неделю открывается одна практика. Отмечайте сделанное, и пейзаж на главной светлеет."],
                ["Статус", "Новичок, участник, активный, эксперт. Растёт от практик, эксперта присваивает команда."],
                ["Кольцо недели и опыт", "Три урока или статьи за неделю замыкают кольцо. За уроки, курсы и заметки начисляются баллы, из них складывается рейтинг месяца."],
                ["Видео", "Уроки идут прямо в приложении. Досмотрите до конца, и урок засчитается сам."],
              ].map(([t, d]) => (
                <div key={t}><div style={{ fontWeight: 600 }}>{t}</div><p className="t-body" style={{ fontSize: 14, marginTop: 2 }}>{d}</p></div>
              ))}
            </div>
            <button className="btn btn-inverse btn-block" style={{ marginTop: 20 }} onClick={() => setAbout(false)}>Понятно</button>
          </div>
        </>
      )}
    </>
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
          Анкета, отметки практик, записи спринта и статус удалятся насовсем. Вернуться можно, заполнив анкету заново.
        </p>
        <button className={m("main")} onClick={removeProfile}>Удалить насовсем</button>
        <button className={m("link")} onClick={pop}>Оставить</button>
      </section>
    </main>
  );
}
