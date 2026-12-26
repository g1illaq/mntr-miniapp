"use client";

import type { ReactNode } from "react";
import type { LibraryItem } from "@/lib/types";
import { currentMonth, FEATURED, monthNo, TOPICS, type Topic } from "@/lib/community";
import { formatDate, plural } from "@/lib/gamification";
import { itemMeta } from "./Cards";
import { KIND_LABEL, useApp } from "./ctx";
import { Bonuses } from "./Bonuses";
import { Facts } from "./ItemView";
import { BackButton, Ico, m } from "./dawn";

const DIAL = Array.from({ length: 36 }, (_, i) => {
  const a = (i * Math.PI) / 18, c = Math.cos(a), s = Math.sin(a);
  return `M${(36 + 25 * c).toFixed(1)} ${(36 + 25 * s).toFixed(1)}L${(36 + 33 * c).toFixed(1)} ${(36 + 33 * s).toFixed(1)}`;
}).join("");
const WAVE = [14, 22, 18, 30, 24, 44, 58, 40, 52, 34, 26, 30, 18, 22, 12];

const LINE = { fill: "none", stroke: "#fff", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const bars = (hs: number[]) => (
  <span style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 68 }}>
    {hs.map((h, i) => <i key={i} style={{ flex: 1, height: h, borderRadius: 9, background: `rgba(255,255,255,${i === hs.length - 1 ? 1 : 0.36})` }} />)}
  </span>
);
const right = { marginLeft: "auto" };

const ART: Record<Topic, ReactNode> = {
  foundation: (
    <svg width="100%" height="64" viewBox="0 0 158 70" {...LINE}>
      <path d="M0 46C18 46 22 14 42 14S66 58 88 58 112 26 130 26 146 34 158 30" /><circle cx="42" cy="14" r="4" fill="#fff" />
    </svg>
  ),
  goals: (
    <svg width="74" height="74" viewBox="0 0 72 72" {...LINE} style={right}>
      <path strokeOpacity={0.7} strokeWidth={1.5} d={DIAL} /><path strokeWidth={2.6} d="M36 36L47 19" /><circle cx="36" cy="36" r="3" fill="#fff" />
    </svg>
  ),
  habits: (
    <svg width="112" height="64" viewBox="0 0 112 64" stroke="#fff" strokeWidth={2} style={right} aria-hidden>
      {Array.from({ length: 15 }, (_, i) => <circle key={i} cx={8 + (i % 5) * 24} cy={8 + Math.floor(i / 5) * 24} r={7} fill="#fff" fillOpacity={i < 9 ? 1 : 0} strokeOpacity={i < 9 ? 1 : 0.5} />)}
    </svg>
  ),
  health: (
    <svg width="100%" height="64" viewBox="0 0 150 66" stroke="#fff" strokeWidth={3} strokeLinecap="round" aria-hidden>
      {WAVE.map((h, i) => <path key={i} d={`M${5 + i * 10} ${33 - h / 2}v${h}`} strokeOpacity={i > 4 && i < 9 ? 1 : 0.55} />)}
    </svg>
  ),
  finance: bars([22, 32, 28, 48, 68]),
  ai: (
    <svg width="112" height="68" viewBox="0 0 112 68" {...LINE} style={right}>
      <path strokeOpacity={0.5} d="M12 14L56 34M12 54L56 34M56 34L100 8M56 34L100 34M56 34L100 60" />
      {[[12, 14], [12, 54], [100, 8], [100, 34], [100, 60]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={5} fill="#3a63b8" />)}
      <circle cx={56} cy={34} r={9} fill="#fff" />
    </svg>
  ),
  learning: (
    <svg width="96" height="66" viewBox="0 0 96 66" {...LINE} style={right}>
      <path d="M48 16C38 6 20 5 6 9v44c14-4 32-3 42 7 10-10 28-11 42-7V9C76 5 58 6 48 16zM48 16v44" /><path strokeOpacity={0.5} d="M18 22c7-1 13 0 18 3M18 34c7-1 13 0 18 3M78 22c-7-1-13 0-18 3M78 34c-7-1-13 0-18 3" />
    </svg>
  ),
  marketing: (
    <svg width="100%" height="64" viewBox="0 0 158 70" {...LINE}>
      <path strokeOpacity={0.4} d="M4 64H154" /><path strokeWidth={2.6} d="M4 56L42 40 70 48 110 20 148 8M132 6L148 8 142 23" /><circle cx="110" cy="20" r="4" fill="#fff" />
    </svg>
  ),
  values: (
    <svg width="100%" height="66" viewBox="0 0 320 66" {...LINE}>
      <path strokeOpacity={0.5} d="M4 58H316" /><path d="M126 58A34 34 0 01194 58" /><path strokeOpacity={0.8} d="M160 4v10M122 20l7 7M198 20l-7 7M106 44h9M205 44h9" />
    </svg>
  ),
};
const TONES = ["mind", "navigation", "thrive", "realization"];

export function Materials() {
  const { items, news, community, push, openLesson, admin } = useApp();
  const rest = items.filter((i) => !i.topic && i.kind !== "promo");
  const course = items.find((i) => i.title.toLowerCase().includes(FEATURED.course));
  const n = monthNo(currentMonth(community.state.today).id);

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
      <section className={m("pic feat")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/dawn/t${n}.webp`} alt="" />
        <div>
          <small>{FEATURED.label}</small>
          <h2>{FEATURED.title}</h2>
          {course ? <button className={m("main")} onClick={() => push({ type: "item", id: course.id })}>Открыть курс</button> : <small>Ссылка скоро появится</small>}
        </div>
      </section>
      <section className={m("panel")} style={{ paddingTop: 6, paddingBottom: 6 }}>
        <button className={m("item")} onClick={() => push({ type: "tips" })}><span><b>Польза из чата</b><small>Находки участников. Добавьте свою</small></span><Ico n="next" size={20} /></button>
      </section>
      <h2 className={m("sub")}>Девять тем</h2>
      <div className={m("two")}>
        {TOPICS.map((t, i) => {
          const n = items.filter((x) => x.topic === t.key).length;
          return (
            <button key={t.key} className={m(`dir ${TONES[(i + (i >> 1)) % 4]}`)} style={i === 8 ? { gridColumn: "1 / -1" } : undefined} onClick={() => push({ type: "topic", key: t.key })}>
              <span><b>{t.title}</b><small>{n ? `${n} ${plural(n, "материал", "материала", "материалов")}` : "Скоро"}</small></span>
              <span>{ART[t.key]}</span>
            </button>
          );
        })}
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

// Тема, а с chat её блок «Материалы из чата»: он открывается отдельным экраном, как курс
export function TopicView({ topic, chat = false }: { topic: Topic; chat?: boolean }) {
  const { items, admin, push, pop } = useApp();
  const t = TOPICS.find((x) => x.key === topic)!;
  const all = items.filter((i) => i.topic === topic), list = all.filter((i) => i.fromChat === chat);
  const inChat = chat ? 0 : all.length - list.length;
  const lessons = list.reduce((n, i) => n + i.lessons.length, 0);
  const count = (n: number) => `${n} ${plural(n, "материал", "материала", "материалов")}`;
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} label={chat ? "Назад к теме" : "Назад к материалам"} />
      <section className={m("panel")}>
        <h1 style={{ fontSize: 28, lineHeight: 1.15, fontWeight: 600, letterSpacing: "-.6px" }}>{chat ? "Материалы из чата" : t.title}</h1>
        <p style={{ marginTop: 8, color: "var(--soft)" }}>{chat ? `Тема: ${t.title}` : t.note}</p>
        {list.length > 0 && <Facts list={list} count={[count(list.length), ...(lessons ? [`${lessons} ${plural(lessons, "урок", "урока", "уроков")}`] : [])]} />}
      </section>
      {(list.length > 0 || !inChat) && (
        <section className={m("panel")}>
          <Rows list={list} />
          {!list.length && <><h2>Здесь пока пусто</h2><small>Первые материалы скоро появятся</small></>}
        </section>
      )}
      {!chat && (inChat > 0 || admin) && (
        <section className={m("panel")}>
          <button className={m("item")} onClick={() => push({ type: "topic", key: topic, chat: true })}>
            <span><b>Материалы из чата</b><small>{inChat ? count(inChat) : "Пока пусто, участники этот блок не видят"}</small></span><Ico n="next" size={20} />
          </button>
        </section>
      )}
      {admin && <button className={m("main")} onClick={() => push({ type: "admin", topic, chat })}>{chat ? "Добавить из чата" : "Добавить материал"}</button>}
    </main>
  );
}
