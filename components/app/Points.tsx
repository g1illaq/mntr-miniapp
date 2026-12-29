import { ANSWER, booksOf, BOOK_FROM, BOOK_PAUSE, CAPS, DEED_XP, MONTH_GIFTS, PARTS, PEOPLE_XP, REVIEW_FROM, SPRINT_XP, STREAK_DAYS, STUDY_DAY, type Part } from "@/lib/community";
import { NOTE_MIN, XP } from "@/lib/gamification";
import { m } from "./dawn";

type Tile = [number, string, string]; // баллы, за что, уточнение в несколько слов
const RULES: Record<Part, { list: Tile[]; note?: string }> = {
  study: { note: `За уроки, статьи и заметки не больше ${STUDY_DAY} в день`, list: [
    [XP.lesson, "Урок", "пройден целиком"],
    [XP.note, "Заметка", `от ${NOTE_MIN} знаков, своими словами`],
    [XP.article, "Статья", "прочитана"],
    [XP.course, "Весь курс", "сверх дневных баллов"],
  ] },
  deed: { list: [
    [DEED_XP.goal, "Цель месяца", "записана"],
    [DEED_XP.practice, "Практика недели", `с ответом от ${ANSWER.min} знаков`],
    [DEED_XP.review, "Итог месяца", `с ${REVIEW_FROM}-го числа, даже если цель не достигнута`],
  ] },
  people: { list: [
    [PEOPLE_XP.question, "Вопрос к созвону", "один за созвон"],
    [PEOPLE_XP.tip, "Польза из чата", "раз в день"],
  ] },
  sprint: { list: [
    [SPRINT_XP.plan, "План", "утром, вовремя"],
    [SPRINT_XP.report, "Отчёт", "вечером, при любом результате"],
    [SPRINT_XP.streak, `${STREAK_DAYS} дня подряд`, "план и отчёт каждый день"],
    [SPRINT_XP.finish, "Итог спринта", "даже если цель не достигнута"],
  ] },
};
export const PART_KEYS = Object.keys(PARTS) as Part[];

// Баллы крупными цифрами: сначала число, потом за что оно. У каждого направления виден его потолок
export function PointRules() {
  return PART_KEYS.map((k) => (
    <div key={k} className={m("part")}>
      <header><h3>{PARTS[k]}</h3><span>до {CAPS[k]} в месяц</span></header>
      <div className={m("pts")}>{RULES[k].list.map(([n, t, d]) => <div key={t}><strong>+{n}</strong><b>{t}</b><small>{d}</small></div>)}</div>
      {RULES[k].note && <small style={{ marginTop: 8 }}>{RULES[k].note}</small>}
    </div>
  ));
}
export function Gifts() {
  return <div className={m("gifts")}>{MONTH_GIFTS.map((g) => <div key={g.from}><strong>{g.from} баллов</strong><span>{g.title}</span></div>)}</div>;
}
// Три книги за разное. who: кто сейчас впереди в этой номинации
export function Books({ month, who = {} }: { month: string; who?: Record<string, string> }) {
  return (
    <>
      <div className={m("parts")}>{booksOf(month).map((b, i) => <div key={b.key}><strong>{i + 1}</strong><span><b>{b.title}</b><small>{b.note}</small>{who[b.key] && <em>{who[b.key]}</em>}</span></div>)}</div>
      <p className={m("rule")}>Для книги нужно минимум <b>{BOOK_FROM} баллов за учёбу</b>. Одному человеку она достаётся не чаще раза в <b>{BOOK_PAUSE}</b>.</p>
    </>
  );
}
