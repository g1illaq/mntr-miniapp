// Общее для сервера и экранов: содержание года, анкета и правила статусов

export interface Month { id: string; theme: string; practices: string[] }
export interface CommunityEvent { date: string; time: string; type: string; title: string; note: string; url: string; call: boolean } // call: общий созвон, в календаре красный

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
  goals: Record<string, string>;    // месяц → личная цель
  level: number;                    // 0 — анкеты нет, дальше по STATUS
}

/* ── Девять тем: по одной на месяц, материалы живут внутри них ───── */
export const TOPICS = [
  { key: "foundation", title: "Фундамент", note: "Мышление, цифровая гигиена, порядок в жизни" },
  { key: "goals", title: "Цели и планирование", note: "Целеполагание и тайм-менеджмент" },
  { key: "habits", title: "Привычки и фокус", note: "Внимание и устойчивые привычки" },
  { key: "health", title: "Энергия и здоровье", note: "Сон, силы и биохакинг" },
  { key: "finance", title: "Финансовая грамотность", note: "Деньги, инвестиции, правила сделок" },
  { key: "ai", title: "ИИ", note: "Нейросети, промты и инструменты" },
  { key: "learning", title: "Эффективное обучение", note: "Чтение, речь и книги" },
  { key: "marketing", title: "Маркетинг и продажи", note: "Профессии, продвижение и заработок" },
  { key: "values", title: "Духовность и ценности", note: "Коран, намерение, внутренняя опора" },
] as const;
export type Topic = (typeof TOPICS)[number]["key"];
export const isTopic = (v: unknown): v is Topic => TOPICS.some((t) => t.key === v);

// Новый пост канала сам попадает в тему по хэштегу; первое совпадение сверху вниз побеждает
const TAG_TOPIC: [string, Topic][] = [
  ["религия", "values"], ["духовность", "values"],
  ["финансы", "finance"], ["ии", "ai"], ["digital", "ai"],
  ["маркетинг", "marketing"], ["продажи", "marketing"], ["hardskills", "marketing"],
  ["здоровье", "health"], ["биохакинг", "health"],
  ["привычки", "habits"], ["фокус", "habits"],
  ["цели", "goals"], ["эффективность", "goals"],
  ["обучение", "learning"], ["библиотека", "learning"], ["softskills", "learning"],
  ["фундамент", "foundation"], ["саморазвитие", "foundation"],
];
export const topicOf = (saved: string | null | undefined, tags: string[]): Topic | null =>
  isTopic(saved) ? saved : TAG_TOPIC.find(([tag]) => tags.includes(tag))?.[1] ?? null;

/* ── Содержание года: темы, практики и события правятся здесь ────── */
const JANUARY = ["Запишите одну цель на месяц", "Уберите одно лишнее дело", "Держите режим семь дней", "Расскажите о результате в чате"];

export const CONTENT_MONTHS: Month[] = Array.from({ length: 12 }, (_, i) => ({
  id: `2027-${String(i + 1).padStart(2, "0")}`,
  theme: TOPICS[i]?.title || "",
  practices: i === 0 ? JANUARY : [],
}));

export const CALL = "Общий созвон";
const event = (date: string, type: string, title: string, note: string, time = "", url = ""): CommunityEvent => ({ date, time, type, title, note, url, call: type === CALL });
export const CONTENT_EVENTS: CommunityEvent[] = [
  event("2027-01-07", "Анонс", "Открытие месяца", "Тема и практика января"),
  event("2027-01-14", "Эфир", "Разбор кейсов", "Спикер уточняется"),
  event("2027-01-19", "Урок", "Урок о мышлении", "Появится в материалах"),
  event("2027-01-22", "Урок", "Разбор книги", "Книга уточняется"),
  event("2027-01-28", CALL, "Созвон комьюнити", "Итоги месяца и вопросы"),
  event("2027-02-01", "Спринт", "Старт спринта", "21 день: план с 9:00 до 10:00, отчёт с 21:00 до 22:00"),
  event("2027-02-20", CALL, "Созвон комьюнити", "Советы и вопросы участников"),
  event("2027-02-21", "Спринт", "Финал спринта", "Подводим итоги трёх недель"),
];

// Обложка раздела «Материалы». Кнопка открывает курс из библиотеки, в названии которого есть слово course
export const FEATURED = { label: "Курс по криптовалюте, 10 уроков", title: "Механика работы биткоина на пальцах", course: "криптовалют" };

/* ── Рейтинг активности: подарки месяца правятся здесь ───────────── */
export const ACTIVE_FROM = 100; // столько баллов за месяц делают его активным
export const MONTH_GIFTS = [
  { from: ACTIVE_FROM, title: "Знак активного месяца", note: "Остаётся в вашем годе навсегда" },
  { from: 250, title: "Вопрос вне очереди", note: "Разберём его первым на созвоне комьюнити" },
];
export const TOP_GIFT = { places: 3, title: "Книга в подарок", note: "Трём участникам с лучшим результатом месяца" };

export interface RatingRow { id: number; name: string; photo: string; mine: boolean; team: boolean; place: number | null; points: number; lessons: number; notes: number }
export interface RatingState {
  month: string; prev: string;
  lists: Record<"month" | "prev" | "all", RatingRow[]>;
  mine: Record<string, number>; // мои баллы по месяцам
}

/* ── Спринты: даты и подарок правятся здесь ──────────────────────── */
export interface Sprint { id: string; title: string; start: string; end: string; team?: boolean } // team — виден только команде
export const SPRINTS: Sprint[] = [
  { id: "2027-02", title: "Спринт февраля", start: "2027-02-01", end: "2027-02-21" },
];
export const SPRINT_GIFT = { places: 3, title: "Книга в подарок", note: "Трём самым активным и продуктивным" };
// Окна по московскому времени. Не заполнил в своё окно: блок закрывается без баллов
export const PLAN_FROM_HOUR = 9, PLAN_UNTIL_HOUR = 10, REPORT_FROM_HOUR = 21, REPORT_UNTIL_HOUR = 22;
export const SPRINT_XP = { plan: 5, report: 5, done: 10, part: 5, none: 0, goal: 30, streak: 10 };
export const STREAK_DAYS = 3;   // столько дней подряд вовремя дают бонус
export const JOIN_DAYS = 3;     // записаться можно в первые дни спринта
export const SPRINT_TEXT = { min: 10, max: 1000 };
export const PLAN_ITEMS = { max: 7, min: 3, length: 160 }; // пунктов в плане и знаков в пункте
export const SPRINT_WEEKS = 3;
export type Outcome = "done" | "part" | "none";
export const OUTCOMES: { key: Outcome; label: string }[] = [{ key: "done", label: "Сделано" }, { key: "part", label: "Частично" }, { key: "none", label: "Не вышло" }];

export interface PlanItem { text: string; done: boolean; note: string }
// wait: окно ещё не открылось, open: можно писать, ok: заполнено, miss: окно закрылось пустым
export type Mark = "wait" | "open" | "ok" | "miss";
export interface SprintDay {
  day: string; items: PlanItem[]; comment: string;
  plan: Mark; report: Mark;
  planPoints: number; reportPoints: number; points: number; // points вместе с бонусом
  bonus: boolean;
}
export type SprintState = { sprint: null } | {
  sprint: { id: string; title: string; start: string; end: string; team: boolean; length: number };
  day: string; planOpen: boolean; reportOpen: boolean;
  joinFrom: string; canJoin: boolean; canEditGoal: boolean; running: boolean; canFinish: boolean;
  goal: { text: string; weeks: string[]; outcome: Outcome | null; from: string } | null; // from: первый день участника
  streak: number;
  days: SprintDay[];
  list: { id: number; name: string; photo: string; mine: boolean; team: boolean; place: number | null; points: number; days: number }[];
};

/* ── Вопросы к общему созвону и чаты ─────────────────────────────── */
export const QUESTION = { min: 5, max: 400, each: 5 }; // each: сколько вопросов к одному созвону
export interface CallQuestion { id: number; date: string; text: string; name: string; mine: boolean }
export interface QuestionsState { team: boolean; list: CallQuestion[] } // команда видит все вопросы, участник только свои
export const CHATS = [
  { key: "general", title: "Общий чат", note: "Вопросы, знакомства, обсуждения" },
  { key: "women", title: "Женский чат", note: "Только для участниц" },
] as const;
export type ChatLinks = Record<string, string>;
export const GOAL_MAX = 160;

/* ── Варианты ответов анкеты ─────────────────────────────────────── */
export const SPHERES = ["Бизнес", "Маркетинг", "Финансы", "IT и ИИ", "Здоровье", "Другое"];
export const WAYS = ["Ответить в чате", "Созвон 20 минут", "Разбор на эфире", "Платно"];
export const SEEK = ["Клиентов", "Партнёра", "Наставника", "Команду", "Окружение", "Знания"];
export const NOW = ["Открыт к вопросам", "Ищу партнёра", "Беру проекты", "Пока наблюдаю"];
export const SHOW = ["Фото", "Город", "Проект", "Telegram"];
export const LIMITS = { name: 80, city: 60, job: 80, project: 100, question: 90, help: 240, exp: 240, goal: 240 } as const;

export const STATUS = ["", "Новичок", "Участник", "Активный", "Эксперт"];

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
