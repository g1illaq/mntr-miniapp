import type { ReactNode } from "react";
import { TOPICS, type Topic } from "@/lib/community";

// Рисунки на плитках тем: тонкие белые линии поверх полупрозрачного стекла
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
      <path strokeOpacity={0.45} d="M4 66H154" /><path strokeWidth={2.4} d="M12 66V50H52V34H92V18H132" /><path strokeOpacity={0.6} d="M52 66V50M92 66V34M132 66V18" /><path strokeWidth={2.4} d="M132 18V3" /><path d="M132 3h17l-5 5 5 5h-17z" fill="#fff" />
    </svg>
  ),
  goals: (
    <svg width="74" height="74" viewBox="0 0 72 72" {...LINE} style={right}>
      <path strokeOpacity={0.7} strokeWidth={1.5} d={DIAL} /><circle cx="36" cy="36" r="15" strokeOpacity={0.6} /><path strokeWidth={2.8} d="M36 36L52 14" /><circle cx="36" cy="36" r="4.5" fill="#fff" />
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
      <path strokeOpacity={0.6} d="M12 14L56 34M12 54L56 34M56 34L100 8M56 34L100 34M56 34L100 60" />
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
    <svg width="100%" height="66" viewBox="0 0 150 66" {...LINE}>
      <path strokeOpacity={0.5} d="M4 62H146" /><path strokeWidth={2.4} d="M45 62V46C45 32 62 29 75 18c13 11 30 14 30 28v16" /><path d="M67 62V51a8 8 0 0116 0v11" /><path strokeOpacity={0.7} d="M26 62V32l5-7 5 7v30M114 62V32l5-7 5 7v30" /><path d="M77 2a6.5 6.5 0 103 11 7.5 7.5 0 01-3-11z" fill="#fff" stroke="none" />
    </svg>
  ),
  // Книги на полке
  library: (
    <svg width="112" height="66" viewBox="0 0 112 66" {...LINE} style={right}>
      <path strokeOpacity={0.5} d="M4 62H108" /><path strokeWidth={2.4} d="M12 62V12h14v50M26 62V20h12v42M38 62V6h16v56" /><path strokeWidth={2.4} d="M62 60L76 16l14 4-13 42" /><path strokeOpacity={0.7} d="M12 22h14M38 18h16M38 50h16M73 26l14 4" />
    </svg>
  ),
  // Спираль ДНК
  biohacking: (
    <svg width="100%" height="64" viewBox="0 0 150 64" {...LINE}>
      <path strokeOpacity={0.5} d="M17 20V44M29 13V51M41 20V44M65 20V44M77 13V51M89 20V44M113 20V44M125 13V51M137 20V44" />
      <path strokeWidth={2.6} d="M5 32C17 4 41 4 53 32S89 60 101 32 137 4 149 32" /><path strokeOpacity={0.7} strokeWidth={2.6} d="M5 32C17 60 41 60 53 32S89 4 101 32 137 60 149 32" />
    </svg>
  ),
};

// Пара строк «О чём курс» на экране темы
const ABOUT: Record<Topic, string> = {
  goals: "Как ставить цели, раскладывать их на шаги и планировать день так, чтобы хватало сил и внимания.",
  foundation: "Основа, на которой держится всё остальное: мышление, честный взгляд на себя и порядок в жизни.",
  habits: "Как держать внимание и превращать полезные действия в привычку.",
  health: "Сон, силы и забота о теле: что помогает чувствовать себя бодро каждый день.",
  finance: "Личные деньги, криптовалюта и правила сделок в исламских финансах: от первых понятий к практике.",
  ai: "Нейросети, промты и инструменты, которые забирают рутину и ускоряют работу.",
  learning: "Как читать, говорить, запоминать и общаться лучше.",
  marketing: "Профессии и навыки, на которых зарабатывают онлайн: реклама, продажи, маркетплейсы, монтаж.",
  values: "Коран, правильное чтение и внутренняя опора: уроки таджвида с нуля и полезные материалы о религии.",
  biohacking: "Как поддерживать тело и голову в форме: анализы, питание, сон, восстановление и полезные привычки.",
  library: "Книги, которые советует комьюнити: о чём каждая, честный отзыв, рецензии и конспекты.",
};
export const topicArt = (key: Topic) => ART[key];
export const topicAbout = (key: Topic) => ABOUT[key];
export const topicTitle = (key: string | null) => TOPICS.find((t) => t.key === key)?.title;
