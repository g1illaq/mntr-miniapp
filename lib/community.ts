// Общее для сервера и экранов: содержание года, анкета и правила статусов

export interface Month { id: string; theme: string; practices: string[] }
export interface CommunityEvent { date: string; time: string; type: string; title: string; note: string; url: string }

export interface MemberProfile {
  name: string; city: string; job: string; project: string;
  question: string; help: string; exp: string; goal: string; now: string;
  spheres: string[]; ways: string[]; seek: string[]; show: string[];
}
export interface MemberCard extends Omit<MemberProfile, "goal" | "show"> {
  id: number; level: number; username: string; photo: string; mine: boolean;
}
export interface CommunityState {
  today: string;                    // ГГГГ-ММ-ДД по Москве
  username: string;
  profile: MemberProfile | null;
  done: Record<string, number[]>;   // месяц → номера закрытых недель
  level: number;                    // 0 — анкеты нет, дальше по STATUS
}

/* ── Содержание года: темы, практики и события правятся здесь ────── */
const JANUARY = ["Запишите одну цель на месяц", "Уберите одно лишнее дело", "Держите режим семь дней", "Расскажите о результате в чате"];

export const CONTENT_MONTHS: Month[] = Array.from({ length: 12 }, (_, i) => ({
  id: `2027-${String(i + 1).padStart(2, "0")}`,
  theme: i === 0 ? "Фундамент" : "",
  practices: i === 0 ? JANUARY : [],
}));

const event = (date: string, type: string, title: string, note: string, time = "", url = ""): CommunityEvent => ({ date, time, type, title, note, url });
export const CONTENT_EVENTS: CommunityEvent[] = [
  event("2027-01-07", "Анонс", "Открытие месяца", "Тема и практика января"),
  event("2027-01-11", "Спринт", "Старт спринта", "Собираемся в ветке «Спринты»"),
  event("2027-01-14", "Эфир", "Разбор кейсов", "Спикер уточняется"),
  event("2027-01-19", "Урок", "Урок о мышлении", "Появится в материалах"),
  event("2027-01-22", "Урок", "Разбор книги", "Книга уточняется"),
  event("2027-01-28", "Эфир", "Созвон комьюнити", "Итоги месяца и вопросы"),
];

// Обложка раздела «Материалы». Кнопка открывает курс из библиотеки, в названии которого есть слово course
export const FEATURED = { label: "Курс по криптовалюте, 10 уроков", title: "Механика работы биткоина на пальцах", course: "криптовалют" };

/* ── Варианты ответов анкеты ─────────────────────────────────────── */
export const SPHERES = ["Бизнес", "Маркетинг", "Финансы", "IT и ИИ", "Здоровье", "Другое"];
export const WAYS = ["Ответить в чате", "Созвон 20 минут", "Разбор на эфире", "Платно"];
export const SEEK = ["Клиентов", "Партнёра", "Наставника", "Команду", "Окружение", "Знания"];
export const NOW = ["Открыт к вопросам", "Ищу партнёра", "Беру проекты", "Пока наблюдаю"];
export const SHOW = ["Фото", "Город", "Проект", "Telegram"];
export const LIMITS = { name: 80, city: 60, job: 80, project: 100, question: 90, help: 240, exp: 240, goal: 240 } as const;

export const STATUS = ["", "Новичок", "Участник", "Активный", "Эксперт"];

/* ── Направления: хэштеги канала → четыре раздела ────────────────── */
export type Direction = "mind" | "navigation" | "thrive" | "realization";
export const DIRECTIONS: Record<Direction, [string, string]> = {
  mind: ["Mind", "Мышление и учёба"],
  navigation: ["Navigation", "Ценности и цели"],
  thrive: ["Thrive", "Энергия и отдых"],
  realization: ["Realization", "Проекты и дела"],
};
const TAG_DIRECTION: Record<string, Direction> = {
  саморазвитие: "mind", образование: "mind", библиотека: "mind", разборы: "mind", softskills: "mind",
  встречи: "navigation", обсуждения: "navigation", анонсы: "navigation", faq: "navigation", религия: "navigation",
  здоровье: "thrive", биохакинг: "thrive", эффективность: "thrive",
  финансы: "realization", hardskills: "realization", digital: "realization", маркетинг: "realization", промокоды: "realization", партнеры: "realization",
};
export function directionOf(tags: string[]): Direction | null {
  for (const t of tags) if (TAG_DIRECTION[t]) return TAG_DIRECTION[t];
  return null;
}

/* ── Даты ────────────────────────────────────────────────────────── */
export const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
export const MONTHS_OF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const moscowToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const monthNo = (id: string) => Number(id.slice(5, 7));
export const humanDate = (d: string) => `${Number(d.slice(8))} ${MONTHS_OF[monthNo(d) - 1]}`;
// Неделя практик открывается 1, 8, 15 и 22 числа
export const opensOn = (month: string, week: number) => `${month}-${String(week * 7 + 1).padStart(2, "0")}`;

export function currentMonth(today: string): Month {
  const id = today.slice(0, 7), ms = CONTENT_MONTHS;
  return ms.find((m) => m.id === id) || (id < ms[0].id ? ms[0] : ms[ms.length - 1]);
}
export const doneIn = (done: Record<string, number[]>, m: Month) => (done[m.id] || []).filter((w) => w < m.practices.length);
// Сколько света в пейзаже месяца: 0 — ночь, 4 — утро
export const lightOf = (done: Record<string, number[]>, m: Month) =>
  m.practices.length ? Math.min(4, Math.round((doneIn(done, m).length / m.practices.length) * 4)) : 1;

export function levelFor(done: Record<string, number[]>, expert: boolean): number {
  if (expert) return 4;
  if (CONTENT_MONTHS.some((m) => m.practices.length > 0 && doneIn(done, m).length === m.practices.length)) return 3;
  return CONTENT_MONTHS.some((m) => doneIn(done, m).length > 0) ? 2 : 1;
}
