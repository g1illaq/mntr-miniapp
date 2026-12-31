import type { Lesson, LessonState, LibraryItem, ProgressState } from "@/lib/types";
import { BASE_CAP, FRESH_CAP, NEWS_DAYS, NEWS_FROM } from "@/lib/community";
import { isReference, justMark, noPoints, toPass } from "@/lib/lesson-parts";
import { clipTrack } from "@/lib/clips";
import { clipRanges, covered, WATCH_ENOUGH, type Range } from "@/lib/watch";

export const WEEK_GOAL = 3;

export const LEVELS = [
  { xp: 0, name: "Новичок" },
  { xp: 10, name: "Участник" },
  { xp: 30, name: "Практик" },
  { xp: 70, name: "Наставник" },
  { xp: 140, name: "Ментор" },
];

// fresh: новый урок или материал, old: любой другой из библиотеки, note: заметка к уроку
export const XP = { fresh: 5, old: 1, note: 1 };
// Новинка: вышла не раньше NEWS_FROM и пройдена в первые NEWS_DAYS дней. Потом материал остаётся в библиотеке и считается старым
export const isFresh = (item: Pick<LibraryItem, "publishedAt">, lesson: Pick<Lesson, "publishedAt"> | null, at: string | number) =>
  [item.publishedAt, lesson?.publishedAt].some((d) => {
    const from = d ? Date.parse(d) : NaN, done = new Date(at).getTime();
    return from >= Date.parse(NEWS_FROM) && from <= done && done - from <= NEWS_DAYS * 86400000;
  });
export const NOTE_MIN = 20;
// Заметка приносит баллы, если в ней есть мысль и она не скопирована из другого урока
export function noteCounts(note: string | null | undefined, seen: Set<string>): boolean {
  const t = (note || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (t.length < NOTE_MIN || seen.has(t)) return false;
  seen.add(t);
  return true;
}
// Когда урок можно засчитать: видео из приложения досмотрено, у текста и файла записана мысль, по ссылке верим на слово
export function canPass(l: Lesson, s: { watched?: Range[] | null; note?: string | null }): boolean {
  if (isReference(l)) return false;
  if (justMark(l)) return true;
  if (noPoints(l.postMessageId)) return l.playable || l.kind === "text"; // баллов нет, верим на слово
  if (l.kind === "text" || (l.kind === "document" && l.playable)) return (s.note || "").trim().length >= NOTE_MIN;
  if (!l.playable) return false;
  if (l.clips) return clipTrack(l.duration, l.clips).every(([a, b]) => covered(clipRanges(s.watched, a, b)) >= (b - a) * 0.9); // каждое видео урока
  return l.external || !l.duration || covered(s.watched) >= l.duration * 0.9; // длина файла и запись в базе могут чуть расходиться
}
// Раньше хранили только место остановки, и до него видео смотрели подряд
export const seenOf = (s?: Pick<LessonState, "watched" | "positionSec">): Range[] => s?.watched ?? (s?.positionSec ? [[0, s.positionSec]] : []);
// Какая часть урока пройдена, от 0 до 1: по ней закрашивается кольцо
export function lessonShare(l: Lesson, s?: LessonState): number {
  if (!s) return 0;
  if (s.status === "completed") return 1;
  return l.duration ? Math.min(WATCH_ENOUGH, covered(seenOf(s)) / l.duration) : 0;
}
export interface News { key: string; item: LibraryItem; lesson?: Lesson; title: string; note: string; at: string }
// Что вышло недавно: блок целиком одной строкой, новые уроки в старом блоке тоже одной
export function newsOf(items: LibraryItem[], now = Date.now()): News[] {
  const from = Math.max(Date.parse(NEWS_FROM), now - NEWS_DAYS * 86400000);
  const fresh = (at: string | null) => !!at && Date.parse(at) >= from && Date.parse(at) <= now;
  return items.filter((i) => i.kind !== "promo").flatMap((item): News[] => {
    if (fresh(item.publishedAt)) return [{ key: `i${item.id}`, item, title: item.title, note: item.lessons.length || !isArticle(item) ? "Новый блок" : "Новая статья", at: item.publishedAt }];
    const list = item.lessons.filter((l) => (l.playable || l.kind === "text") && fresh(l.publishedAt)).sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
    if (!list.length) return [];
    const at = list[0].publishedAt!;
    return list.length === 1
      ? [{ key: list[0].key, item, lesson: list[0], title: list[0].title, note: `Новый урок, ${item.title}`, at }]
      : [{ key: `n${item.id}`, item, title: item.title, note: `Новые уроки: ${list.length}`, at }];
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
export const readMin = (text: string) => Math.max(1, Math.round(text.length / 1100));
// Сколько займёт материал. more: часть уроков ещё без длительности, поэтому «от»
export function studyTime(items: LibraryItem[]): { sec: number; more: boolean } {
  let sec = 0, more = false;
  for (const i of items) {
    if (i.studyMin) { sec += i.studyMin * 60; continue; }
    if (!i.lessons.length) { if (isArticle(i)) sec += readMin(i.body) * 60; else more = true; }
    for (const l of i.lessons) {
      if (l.duration) sec += l.duration;
      else if (l.kind === "text") sec += readMin(l.description || "") * 60;
      else more = true;
    }
  }
  return { sec, more };
}
export const isArticle = (i: LibraryItem) => !i.lessons.length && i.kind !== "course" && i.kind !== "collection";
export const points = (n: number) => `${n} ${plural(n, "балл", "балла", "баллов")}`;

export interface Activity {
  at: Date;
  kind: "lesson" | "article";
  itemId: number;
  lessonKey?: string;
  title: string;
  itemTitle: string;
}

// Сколько баллов за учёбу ещё поместится в этом месяце: отдельно за новинки, отдельно за старые материалы и заметки. Месяц московский, как в рейтинге.
// Дату заметки не знаем, считаем её днём урока
export function studyRoom(items: LibraryItem[], p: ProgressState, now = Date.now()): { fresh: number; base: number } {
  const month = (at: string | number) => new Date(new Date(at).getTime() + 10800000).toISOString().slice(0, 7);
  const seen = new Set<string>();
  let fresh = 0, base = 0;
  const add = (item: LibraryItem, lesson: Lesson | null, at: string) => { if (month(at) === month(now)) { if (isFresh(item, lesson, at)) fresh += XP.fresh; else base += XP.old; } };
  for (const item of items) {
    if (noPoints(item.messageId)) continue;
    for (const l of toPass(item.lessons)) {
      const s = p.lessons[l.key];
      if (s?.status !== "completed" || !s.completedAt) continue;
      add(item, l, s.completedAt);
      if (noteCounts(s.note, seen) && month(s.completedAt) === month(now)) base += XP.note;
    }
    if (isArticle(item) && p.posts[String(item.id)]) add(item, null, p.posts[String(item.id)]);
  }
  return { fresh: Math.max(0, FRESH_CAP - fresh), base: Math.max(0, BASE_CAP - base) };
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function startOfWeek(d = new Date()): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

// Все завершения пользователя по времени — для истории, серии и календаря
export function activities(items: LibraryItem[], p: ProgressState): Activity[] {
  const out: Activity[] = [];
  for (const item of items) {
    for (const l of item.lessons) {
      const s = p.lessons[l.key];
      if (s?.status === "completed" && s.completedAt) {
        out.push({ at: new Date(s.completedAt), kind: "lesson", itemId: item.id, lessonKey: l.key, title: l.title, itemTitle: item.title });
      }
    }
    const read = p.posts[String(item.id)];
    if (read && item.lessons.length === 0) {
      out.push({ at: new Date(read), kind: "article", itemId: item.id, title: item.title, itemTitle: item.title });
    }
  }
  return out.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export function courseProgress(item: LibraryItem, p: ProgressState) {
  const lessons = toPass(item.lessons), total = lessons.length;
  const done = lessons.filter((l) => p.lessons[l.key]?.status === "completed").length;
  const started = lessons.some((l) => p.lessons[l.key]);
  const complete = total > 0 ? done === total : !!p.posts[String(item.id)];
  return { total, done, started: started || complete, complete, ratio: total ? done / total : complete ? 1 : 0 };
}

export function nextLesson(item: LibraryItem, p: ProgressState) {
  return toPass(item.lessons).find((l) => p.lessons[l.key]?.status !== "completed") || null;
}

export function streak(acts: Activity[], now = new Date()): number {
  const days = new Set(acts.map((a) => dayKey(a.at)));
  const d = new Date(now);
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // серия не сгорает, пока не закончился сегодняшний день
  let n = 0;
  while (days.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function bestStreak(acts: Activity[]): number {
  const days = [...new Set(acts.map((a) => { const d = new Date(a.at); d.setHours(0, 0, 0, 0); return d.getTime(); }))].sort();
  let best = 0, cur = 0;
  days.forEach((t, i) => {
    cur = i > 0 && t - days[i - 1] <= 86400000 * 1.5 ? cur + 1 : 1;
    best = Math.max(best, cur);
  });
  return best;
}

export function weekCount(acts: Activity[], now = new Date()): number {
  const s = startOfWeek(now).getTime();
  return acts.filter((a) => a.at.getTime() >= s).length;
}

export function dayCounts(acts: Activity[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of acts) m.set(dayKey(a.at), (m.get(dayKey(a.at)) || 0) + 1);
  return m;
}
export { dayKey };

export function totalXp(items: LibraryItem[], p: ProgressState): number {
  let xp = 0;
  const seen = new Set<string>();
  const got = (item: LibraryItem, lesson: Lesson | null, at: string) => (isFresh(item, lesson, at) ? XP.fresh : XP.old);
  for (const item of items) {
    if (noPoints(item.messageId)) continue;
    for (const l of toPass(item.lessons)) {
      const s = p.lessons[l.key];
      if (s?.status === "completed" && s.completedAt) xp += got(item, l, s.completedAt) + (noteCounts(s.note, seen) ? XP.note : 0);
    }
    const read = p.posts[String(item.id)];
    if (isArticle(item) && read) xp += got(item, null, read);
  }
  return xp;
}

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] || null;
  return { index: i, name: cur.name, xp, floor: cur.xp, next, ratio: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

export interface Achievement {
  id: string;
  title: string;
  hint: string;
  value: number;
  target: number;
}

export function achievements(items: LibraryItem[], p: ProgressState, acts: Activity[]): Achievement[] {
  const lessonsDone = acts.filter((a) => a.kind === "lesson").length;
  const coursesDone = items.filter((i) => i.lessons.length && courseProgress(i, p).complete).length;
  const notes = Object.values(p.lessons).filter((s) => s.note?.trim()).length;
  const topics = new Set(acts.flatMap((a) => items.find((i) => i.id === a.itemId)?.tags.slice(0, 1) || [])).size;
  const maxDay = Math.max(0, ...dayCounts(acts).values());
  const weeks = new Map<number, number>();
  for (const a of acts) {
    const w = startOfWeek(a.at).getTime();
    weeks.set(w, (weeks.get(w) || 0) + 1);
  }
  const ringClosed = [...weeks.values()].some((n) => n >= WEEK_GOAL) ? 1 : 0;
  const best = bestStreak(acts);

  return [
    { id: "first", title: "Первый шаг", hint: "Пройдите первый урок или материал", value: Math.min(acts.length, 1), target: 1 },
    { id: "ring", title: "Кольцо замкнуто", hint: `${WEEK_GOAL} материала за одну неделю`, value: ringClosed, target: 1 },
    { id: "streak3", title: "Три дня подряд", hint: "Занимайтесь три дня без пропусков", value: Math.min(best, 3), target: 3 },
    { id: "streak7", title: "Неделя в ритме", hint: "Семь дней подряд", value: Math.min(best, 7), target: 7 },
    { id: "course", title: "Курс пройден", hint: "Досмотрите все уроки одного курса", value: Math.min(coursesDone, 1), target: 1 },
    { id: "ten", title: "Десятка", hint: "Десять пройденных уроков", value: Math.min(lessonsDone, 10), target: 10 },
    { id: "notes", title: "Конспектист", hint: "Пять заметок к урокам", value: Math.min(notes, 5), target: 5 },
    { id: "wide", title: "Широкий взгляд", hint: "Материалы из трех разных тем", value: Math.min(topics, 3), target: 3 },
    { id: "marathon", title: "Марафон", hint: "Пять уроков за один день", value: Math.min(maxDay, 5), target: 5 },
  ];
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec) return "";
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (h) return `${h} ч ${m ? `${m} мин` : ""}`.trim();
  return `${Math.max(1, m)} мин`;
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export function formatDate(d: Date | string, withTime = false): string {
  const x = new Date(d);
  const now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const time = `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
  let day: string;
  if (dayKey(x) === dayKey(now)) day = "сегодня";
  else if (dayKey(x) === dayKey(y)) day = "вчера";
  else day = `${x.getDate()} ${MONTHS[x.getMonth()]}${x.getFullYear() !== now.getFullYear() ? ` ${x.getFullYear()}` : ""}`;
  return withTime ? `${day}, ${time}` : day;
}
