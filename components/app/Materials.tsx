"use client";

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

export function Materials() {
  const { items, news, push, openLesson, admin } = useApp();
  const rest = items.filter((i) => !i.topic && i.kind !== "promo");

  return (
    <main className={m("view")}>
      <h1 className={m("big")} style={{ fontSize: 36 }}>Материалы</h1>
      {news.length > 0 && (
        <section className={m("panel news")}>
          <h2>Новое</h2>
          {news.slice(0, 5).map((n) => (
            <button key={n.key} className={m("item")} onClick={() => (n.lesson ? openLesson(n.item, n.lesson) : push({ type: "item", id: n.item.id }))}>
              <span><b>{n.title}</b><small>{n.note}, {formatDate(n.at)}</small></span><Ico n="next" size={20} />
            </button>
          ))}
        </section>
      )}
      <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
        <button className={m("item")} onClick={() => push({ type: "tips" })}><span><b>Польза из чата</b><small>Находки участников. Добавьте свою</small></span><Ico n="next" size={20} /></button>
      </section>
      <h2 className={m("sub")}>Темы</h2>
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
      <Bonuses />
      {rest.length > 0 && (
        <>
          <h2 className={m("sub")}>Ещё для участников</h2>
          <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}><Rows list={rest} /></section>
        </>
      )}
      {admin && <button className={m("main")} onClick={() => push({ type: "admin" })}>Открыть админку</button>}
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
