"use client";

import type { ReactNode } from "react";
import { currentMonth, DIRECTIONS, directionOf, FEATURED, monthNo, type Direction } from "@/lib/community";
import { itemMeta } from "./Cards";
import { KIND_LABEL, useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";

const DIAL = Array.from({ length: 36 }, (_, i) => {
  const a = (i * Math.PI) / 18, c = Math.cos(a), s = Math.sin(a);
  return `M${(36 + 25 * c).toFixed(1)} ${(36 + 25 * s).toFixed(1)}L${(36 + 33 * c).toFixed(1)} ${(36 + 33 * s).toFixed(1)}`;
}).join("");
const WAVE = [14, 22, 18, 30, 24, 44, 58, 40, 52, 34, 26, 30, 18, 22, 12];

const ART: Record<Direction, ReactNode> = {
  mind: (
    <svg width="100%" height="64" viewBox="0 0 158 70" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="M0 46C18 46 22 14 42 14S66 58 88 58 112 26 130 26 146 34 158 30" /><circle cx="42" cy="14" r="4" fill="#fff" />
    </svg>
  ),
  navigation: (
    <svg width="74" height="74" viewBox="0 0 72 72" fill="none" stroke="#fff" strokeLinecap="round" style={{ marginLeft: "auto" }} aria-hidden>
      <path strokeOpacity={0.7} strokeWidth={1.5} d={DIAL} /><path strokeWidth={2.6} d="M36 36L47 19" /><circle cx="36" cy="36" r="3" fill="#fff" />
    </svg>
  ),
  thrive: (
    <svg width="100%" height="64" viewBox="0 0 150 66" stroke="#fff" strokeWidth={3} strokeLinecap="round" aria-hidden>
      {WAVE.map((h, i) => <path key={i} d={`M${5 + i * 10} ${33 - h / 2}v${h}`} strokeOpacity={i > 4 && i < 9 ? 1 : 0.55} />)}
    </svg>
  ),
  realization: (
    <span style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 68 }}>
      {[22, 32, 28, 48, 68].map((h, i) => <i key={i} style={{ flex: 1, height: h, borderRadius: 9, background: `rgba(255,255,255,${i === 4 ? 1 : 0.36})` }} />)}
    </span>
  ),
};

export function Materials() {
  const { items, community, push } = useApp();
  const course = items.find((i) => i.title.toLowerCase().includes(FEATURED.course));
  const n = monthNo(currentMonth(community.state.today).id);

  return (
    <main className={m("view")}>
      <h1 className={m("big")} style={{ fontSize: 36 }}>Материалы</h1>
      <section className={m("pic feat")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/dawn/t${n}.webp`} alt="" />
        <div>
          <small>{FEATURED.label}</small>
          <h2>{FEATURED.title}</h2>
          {course ? <button className={m("main")} onClick={() => push({ type: "item", id: course.id })}>Открыть курс</button> : <small>Ссылка скоро появится</small>}
        </div>
      </section>
      <h2 className={m("sub")}>Четыре направления</h2>
      <div className={m("two")}>
        {(Object.keys(DIRECTIONS) as Direction[]).map((k) => (
          <button key={k} className={m(`dir ${k}`)} onClick={() => push({ type: "direction", key: k })}>
            <span><b>{DIRECTIONS[k][0]}</b><small>{DIRECTIONS[k][1]}</small></span>
            <span>{ART[k]}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

export function DirectionView({ dir }: { dir: Direction }) {
  const { items, push, pop } = useApp();
  const list = items.filter((i) => directionOf(i.tags) === dir);
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} label="Назад к материалам" />
      <h1 className={m("big")}><b>{DIRECTIONS[dir][0]}</b></h1>
      <p style={{ color: "var(--soft)" }}>{DIRECTIONS[dir][1]}</p>
      <section className={m("panel")}>
        {list.map((i) => (
          <button key={i.id} className={m("item")} onClick={() => push({ type: "item", id: i.id })}>
            <span><b>{i.title}</b><small>{KIND_LABEL[i.kind]}, {itemMeta(i).toLowerCase()}</small></span>
            <Ico n="next" size={20} />
          </button>
        ))}
        {!list.length && <><h2>Здесь пока пусто</h2><small>Первые материалы появятся вместе с темой месяца</small></>}
      </section>
    </main>
  );
}
