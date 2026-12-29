"use client";

import { useState } from "react";
import type { LibraryItem } from "@/lib/types";
import { TOPICS, type Topic } from "@/lib/community";
import { courseProgress, formatDate, plural } from "@/lib/gamification";
import { itemMeta } from "./Cards";
import { KIND_LABEL, useApp } from "./ctx";
import { Bonuses } from "./Bonuses";
import { Hero, Stats, TopBar, releasedCount } from "./ItemView";
import { Ico, m } from "./dawn";
import { topicAbout, topicArt } from "./topics";
import { lessonCount } from "@/lib/lesson-parts";

const TONES = ["mind", "navigation", "thrive", "realization"];

const norm = (t: string) => t.toLowerCase().replace(/ё/g, "е");
const FOUND_MAX = 30;

// Поиск сразу по курсам и урокам: слова могут стоять в любом порядке
function Found({ query }: { query: string }) {
  const { items, push, openLesson } = useApp();
  const words = norm(query).split(/\s+/).filter(Boolean), has = (t: string) => { const x = norm(t); return words.every((w) => x.includes(w)); };
  const courses = items.filter((i) => i.kind !== "promo" && has(`${i.title} ${i.subtitle || ""}`));
  const lessons = items.filter((i) => i.kind !== "promo").flatMap((item) => item.lessons.filter((l) => !l.parent && has(l.title)).map((lesson) => ({ item, lesson })));
  if (!courses.length && !lessons.length) return <section className={m("panel")}><h2>Ничего не нашлось</h2><p style={{ fontSize: 15, color: "var(--soft)", marginTop: 6 }}>Попробуйте одно короткое слово: «цели», «продажи», «сон».</p></section>;
  return (
    <>
      {courses.length > 0 && <><h2 className={m("sub")}>Курсы</h2><section className={m("panel today")}><Rows list={courses} /></section></>}
      {lessons.length > 0 && (
        <>
          <h2 className={m("sub")}>Уроки</h2>
          <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
            {lessons.slice(0, FOUND_MAX).map(({ item, lesson }) => (
              <button key={lesson.key} className={m("item")} onClick={() => (lesson.playable || lesson.kind === "text" ? openLesson(item, lesson) : push({ type: "item", id: item.id }))}>
                <span><b>{lesson.title}</b><small>{item.title}</small></span><Ico n="next" size={20} />
              </button>
            ))}
          </section>
          {lessons.length > FOUND_MAX && <p className={m("sub")} style={{ fontSize: 14 }}>Показаны первые {FOUND_MAX}. Уточните запрос.</p>}
        </>
      )}
    </>
  );
}

export function Materials() {
  const { items, news, push, openLesson, admin } = useApp();
  const [query, setQuery] = useState(""), [allNews, setAllNews] = useState(false);
  const rest = items.filter((i) => !i.topic && i.kind !== "promo"), fresh = news.slice(0, allNews ? 5 : 1), more = Math.min(news.length, 5) - 1;

  return (
    <main className={m("view home")}>
      <h1 className={m("big")} style={{ fontSize: 36 }}>Материалы</h1>
      <label className={m("search")}>
        <Ico n="find" size={20} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти курс или урок" aria-label="Найти курс или урок" autoComplete="off" />
      </label>
      {query.trim() ? <Found query={query} /> : (
        <>
          {fresh.length > 0 && (
            <section className={m("panel news")}>
              {fresh.map((n) => (
                <button key={n.key} className={m("item")} onClick={() => (n.lesson ? openLesson(n.item, n.lesson) : push({ type: "item", id: n.item.id }))}>
                  <span><small>{n.note}, {formatDate(n.at)}</small><b>{n.title}</b></span><Ico n="next" size={20} />
                </button>
              ))}
              {more > 0 && <button className={m("link")} onClick={() => setAllNews(!allNews)} aria-expanded={allNews}>{allNews ? "Свернуть" : `Ещё ${more} ${plural(more, "новинка", "новинки", "новинок")}`}</button>}
            </section>
          )}
          <div className={m("two")}>
            {TOPICS.map((t, i) => {
              const list = items.filter((x) => x.topic === t.key), inside = list.reduce((s, x) => s + lessonCount(x), 0), n = list.length;
              const blocks = t.key === "library" ? plural(n, "раздел", "раздела", "разделов") : plural(n, "курс", "курса", "курсов");
              return (
                <button key={t.key} className={m(`dir ${TONES[(i + (i >> 1)) % 4]}`)} onClick={() => push({ type: "topic", key: t.key })}>
                  <span><b>{t.title}</b><small>{n ? `${n} ${blocks}` : "Скоро"}{inside > 0 && <><br />{inside} {plural(inside, "материал", "материала", "материалов")}</>}</small></span>
                  <span style={{ zoom: 0.84 }}>{topicArt(t.key)}</span>
                </button>
              );
            })}
            {/* Нечётное число тем: последнее место занимает такая же плитка, а не пустота */}
            {TOPICS.length % 2 > 0 && (
              <div className={m("dir soon")}><span><b>Новые курсы</b><small>Скоро добавим</small></span><Ico n="add" size={40} /></div>
            )}
          </div>
          <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
            <button className={m("item")} onClick={() => push({ type: "tips" })}><span><b>Польза из чата</b><small>Находки участников</small></span><Ico n="next" size={20} /></button>
            <Rows list={rest} />
          </section>
          <Bonuses />
          {admin && <button className={m("main")} onClick={() => push({ type: "admin" })}>Открыть админку</button>}
        </>
      )}
    </main>
  );
}

function Rows({ list }: { list: LibraryItem[] }) {
  const { push } = useApp();
  return list.map((i) => (
    <button key={i.id} className={m("item")} onClick={() => push({ type: "item", id: i.id })}>
      <span><b>{i.title}</b><small>{i.kind === "promo" ? KIND_LABEL.promo : `${KIND_LABEL[i.kind]}, ${itemMeta(i).toLowerCase()}`}</small></span>
      <Ico n="next" size={20} />
    </button>
  ));
}

// Карточка подкурса: номер, о чём он, сколько уроков и времени, сколько вышло и пройдено
function SubCourse({ item, no }: { item: LibraryItem; no: number }) {
  const { push, progress } = useApp();
  const p = courseProgress(item, progress), total = lessonCount(item), out = releasedCount(item);
  return (
    <button className="sub-card" onClick={() => push({ type: "item", id: item.id })}>
      <i className="sub-no">{no}</i>
      <span>
        <b>{item.title}</b>
        {item.subtitle && <em className="clamp-3">{item.subtitle}</em>}
        <span className="tags">
          <span>{itemMeta(item)}</span>
          {total > 1 && <span>{out < total ? `вышло ${out} из ${total}` : "вышли все"}</span>}
        </span>
        {p.done > 0 && <><span className="bar"><i style={{ width: `${p.ratio * 100}%` }} /></span><small>{p.complete ? "Всё пройдено" : `Пройдено ${p.done} из ${p.total}`}</small></>}
      </span>
      <Ico n="next" size={20} />
    </button>
  );
}

// Тема, а с chat её блок «Материалы из чата»: он открывается отдельным экраном, как курс
export function TopicView({ topic, chat = false }: { topic: Topic; chat?: boolean }) {
  const { items, admin, push } = useApp();
  const t = TOPICS.find((x) => x.key === topic)!, books = topic === "library";
  const all = items.filter((i) => i.topic === topic), list = all.filter((i) => i.fromChat === chat);
  const inChat = chat ? 0 : all.length - list.length;
  const count = (n: number) => `${n} ${plural(n, "материал", "материала", "материалов")}`;
  return (
    <main className="read light">
      <TopBar />
      <Hero over={chat ? t.title : books ? "Материалы" : "Курс"} title={chat ? "Материалы из чата" : t.title} />
      <div className="sheet-body with-nav">
        <section className="panel lead">
          <h2>{chat || books ? "Что здесь" : "О чём курс"}</h2>
          <p>{chat ? "Полезное, чем участники делились в чате по этой теме." : topicAbout(topic)}</p>
        </section>
        {list.length > 0 && <Stats list={list} topic />}
        {list.length > 0 && <h2 className="split">{chat ? "Материалы" : books ? "Разделы" : "Подкурсы"}<b>{list.length}</b></h2>}
        {list.map((i, n) => <SubCourse key={i.id} item={i} no={n + 1} />)}
        {!list.length && !inChat && <section className="panel lead"><h2>Здесь пока пусто</h2><p>Первые материалы скоро появятся</p></section>}
        {!chat && (inChat > 0 || admin) && (
          <button className="sub-card" onClick={() => push({ type: "topic", key: topic, chat: true })}>
            <i className="sub-no"><Ico n="chat" size={20} /></i>
            <span><b>Материалы из чата</b><small>{inChat ? count(inChat) : "Пока пусто, участники этот блок не видят"}</small></span><Ico n="next" size={20} />
          </button>
        )}
        {admin && <button className="btn btn-primary btn-block" onClick={() => push({ type: "admin", topic, chat })}>{chat ? "Добавить из чата" : "Добавить материал"}</button>}
      </div>
    </main>
  );
}
