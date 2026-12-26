"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { MONTHS, monthNo, STATUS, type Month } from "@/lib/community";

// Классы визуала «Рассвет» живут с префиксом m-: m("panel facts") → "m-panel m-facts"
export const m = (names: string) => names.split(" ").filter(Boolean).map((n) => `m-${n}`).join(" ");

const ICONS = {
  chart: <path d="M5 19v-7m7 7V4m7 15V9"/>,
  rank: <path d="M3 17 10 10l4 4 7-9m-7 0h7v7"/>,
  play: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></>,
  archive: <path d="M3 4h18v5H3zM5 9v11h14V9M10 13h4"/>,
  refresh: <path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>,

  home: <path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" />,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /></>,
  materials: <path d="M5 4h4v16H5zM10 4h4v16h-4zM15 5l3.5-1 3 15-3.5 1z" />,
  news: <><path d="M4 10v4a1 1 0 001 1h3l8 4V5L8 9H5a1 1 0 00-1 1z" /><path d="M19 9.5a4 4 0 010 5" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 4.5a3.5 3.5 0 010 7M18 14c2 1 3 3 3 6" /></>,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 4-7 8-7s8 2 8 7" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  ok: <path d="M5 12l5 5 9-10" />,
  add: <path d="M12 5v14M5 12h14" />,
  no: <path d="M7 7l10 10M17 7L7 17" />,
  chat: <path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z" />,
  find: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
};
export function Ico({ n, size = 22 }: { n: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[n]}
    </svg>
  );
}

const initials = (n: string) => n.split(" ").slice(0, 2).map((x) => [...x][0] || "").join("").toUpperCase();
export function Avatar({ name, photo, i = 0, size = "" }: { name: string; photo?: string | null; i?: number; size?: "" | "l" | "xl" }) {
  return photo && /^https:\/\//.test(photo) ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={m(`ava ${size}`)} src={photo} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className={m(`ava c${i % 4} ${size}`)} aria-hidden>{initials(name)}</span>
  );
}

export function Dots({ level }: { level: number }) {
  return (
    <span className={m("lvl")}>
      <span className={m("dots")} aria-hidden>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= level ? m("on") : undefined} />)}</span>
      <small>{STATUS[level]}</small>
    </span>
  );
}

const TICKS = Array.from({ length: 40 }, (_, i) => {
  const a = Math.PI * (1 - (i + 0.5) / 40), c = Math.cos(a), s = Math.sin(a);
  return `M${(70 + 54 * c).toFixed(1)} ${(70 - 54 * s).toFixed(1)}L${(70 + 67 * c).toFixed(1)} ${(70 - 67 * s).toFixed(1)}`;
});
export function Gauge({ done, all }: { done: number; all: number }) {
  return (
    <div className={m("gauge")}>
      <svg width="100%" viewBox="0 0 140 76" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
        {TICKS.map((d, i) => <path key={i} d={d} opacity={i < (done / all) * 40 ? 1 : 0.28} />)}
      </svg>
      <p>{done}<b> из {all}</b></p>
    </div>
  );
}

export function MonthPic({ month, look = "", note, mark }: { month: Month; look?: "" | "shut" | "cur"; note?: string; mark?: boolean }) {
  return (
    <div className={m(`pic ${look}`)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/dawn/t${monthNo(month.id)}.webp`} alt="" loading="lazy" />
      {mark && <span className={m("mark")} role="img" aria-label="Активный месяц"><Ico n="ok" size={14} /></span>}
      <div>{MONTHS[monthNo(month.id) - 1]}{note && <small>{note}</small>}</div>
    </div>
  );
}

export function BackButton({ onClick, label = "Назад" }: { onClick: () => void; label?: string }) {
  return <button className={m("round")} onClick={onClick} aria-label={label}><Ico n="back" size={20} /></button>;
}

// Экран поверх вкладки. Неактивный слой прячем, но не размонтируем, чтобы не терять прокрутку
export function Layer({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  return <div className="push" style={{ animation: "none", visibility: hidden ? "hidden" : undefined }}>{children}</div>;
}

/* ── Пейзаж на фоне ──────────────────────────────────────────────── */
export interface Scene { src: string; brightness?: number }
// Гора Пабаку в пяти кадрах, от ночи до рассвета. Фон у всех месяцев один, id оставлен для будущих пейзажей
export function monthScene(_id: string, light: number): Scene {
  return { src: `peak-${light}` };
}
// Остальные вкладки: те же горы, чуть темнее, чтобы текст поверх читался
export const TAB_SCENE: Scene = { src: "peak-1", brightness: 0.8 };
// Курсы, уроки и статьи: здесь читают, поэтому фон тише
export const READ_SCENE: Scene = { src: "peak-0", brightness: 0.62 };

export function Backdrop({ src, brightness }: Scene) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let live = true;
    const img = new Image();
    img.alt = "";
    if (brightness) img.style.filter = `brightness(${brightness})`;
    img.onload = () => {
      if (!live) return;
      const old = [...el.children];
      el.append(img);
      img.getBoundingClientRect(); // чтобы переход прозрачности начался с нуля
      img.classList.add("m-on");
      setTimeout(() => old.forEach((o) => o.remove()), 1300);
    };
    img.src = `/dawn/${src}.webp`;
    return () => { live = false; };
  }, [src, brightness]);
  return <div className={m("bg")} ref={box} aria-hidden />;
}
