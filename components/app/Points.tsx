import { MONTH_GIFTS, SPRINT_XP, STREAK_DAYS, TOP_GIFT } from "@/lib/community";
import { NOTE_MIN, XP } from "@/lib/gamification";
import { m } from "./dawn";

type Tile = [number, string, string]; // баллы, за что, уточнение в несколько слов
export const ACTIVITY: Tile[] = [
  [XP.lesson, "Урок", "пройден целиком"],
  [XP.note, "Заметка", `от ${NOTE_MIN} знаков, своими словами`],
  [XP.article, "Статья", "прочитана"],
  [XP.course, "Весь курс", "сверх баллов за уроки"],
];
export const SPRINT: Tile[] = [
  [SPRINT_XP.plan, "План", "утром, вовремя"],
  [SPRINT_XP.report, "Отчёт", "вечером, вовремя"],
  [SPRINT_XP.done, "Всё сделано", `сделана часть: +${SPRINT_XP.part}`],
  [SPRINT_XP.streak, `${STREAK_DAYS} дня подряд`, "план и отчёт каждый день"],
  [SPRINT_XP.goal, "Цель достигнута", "в конце спринта"],
];
export const GIFTS: [string, string][] = [
  ...MONTH_GIFTS.map((g): [string, string] => [`${g.from} баллов`, g.title]),
  [`1–${TOP_GIFT.places} место`, TOP_GIFT.title],
];

// Баллы крупными цифрами: сначала число, потом за что оно
export function PointTiles({ list }: { list: Tile[] }) {
  return <div className={m("pts")}>{list.map(([n, t, d]) => <div key={t}><strong>+{n}</strong><b>{t}</b><small>{d}</small></div>)}</div>;
}
export function Gifts() {
  return <div className={m("gifts")}>{GIFTS.map(([n, t]) => <div key={n}><strong>{n}</strong><span>{t}</span></div>)}</div>;
}
