// Общее для сервера и экранов: содержание года, анкета и правила статусов

export interface Month { id: string; theme: string; practices: string[] }
export interface CommunityEvent { id: number; date: string; time: string; type: string; title: string; note: string; url: string; call: boolean; lesson?: { item: number; key: string } } // call: общий созвон, в календаре красный; lesson: урок уже вышел, его можно открыть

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
  plans: Record<string, GoalPlan>;  // месяц → разбор цели на задачи
  level: number;                    // 0 — анкеты нет, дальше по STATUS
}

/* ── Темы: материалы живут внутри них. Темы месяцев отдельно, в MONTH_TOPICS ───── */
export const TOPICS = [
  { key: "goals", title: "Soft Skills", note: "Речь, мышление, цели и личная эффективность" },
  { key: "habits", title: "Привычки и фокус", note: "Внимание и устойчивые привычки" },
  { key: "health", title: "Энергия и здоровье", note: "Сон, силы и забота о теле" },
  { key: "finance", title: "Финансовая грамотность", note: "Деньги, инвестиции, правила сделок" },
  { key: "ai", title: "ИИ", note: "Нейросети, промты и инструменты" },
  { key: "smm", title: "Маркетинг", note: "SMM, контент, съёмка и продвижение" },
  { key: "marketing", title: "Профессии", note: "Продажи, маркетплейсы и заработок" }, // ключ старый, раздел «Маркетинг» это smm
  { key: "values", title: "Духовность и религия", note: "Коран, намерение, внутренняя опора" },
  { key: "biohacking", title: "Биохакинг", note: "Анализы, питание, сон и восстановление" },
  { key: "library", title: "Библиотека комьюнити", note: "Книги с отзывами и рецензиями" },
] as const;
export type Topic = (typeof TOPICS)[number]["key"];
export const isTopic = (v: unknown): v is Topic => TOPICS.some((t) => t.key === v);

// Новый пост канала сам попадает в тему по хэштегу; первое совпадение сверху вниз побеждает
const TAG_TOPIC: [string, Topic][] = [
  ["религия", "values"], ["духовность", "values"],
  ["финансы", "finance"], ["ии", "ai"], ["digital", "ai"],
  ["маркетинг", "marketing"], ["продажи", "marketing"], ["hardskills", "marketing"],
  ["здоровье", "health"], ["биохакинг", "biohacking"],
  ["привычки", "habits"], ["фокус", "habits"],
  ["цели", "goals"], ["эффективность", "goals"],
  ["обучение", "goals"], ["библиотека", "library"], ["softskills", "goals"],
  ["фундамент", "goals"], ["саморазвитие", "goals"],
];
export const topicOf = (saved: string | null | undefined, tags: string[]): Topic | null =>
  isTopic(saved) ? saved : TAG_TOPIC.find(([tag]) => tags.includes(tag))?.[1] ?? null;

/* ── Содержание года: темы и практики правятся здесь ────── */
const MONTH_TOPICS = [
  "Цели и планирование", "Фундамент", "Привычки и фокус", "Энергия и здоровье", "Финансовая грамотность",
  "ИИ", "Эффективное обучение", "Маркетинг и продажи", "Духовность и религия",
]; // дальше «Тема скоро»
export const GOAL_PRACTICE = "Запишите одну цель на месяц"; // отметить можно, когда цель записана
const JANUARY = [GOAL_PRACTICE, "Уберите одно лишнее дело", "Держите режим семь дней", "Расскажите о результате в чате"];

export const CONTENT_MONTHS: Month[] = Array.from({ length: 12 }, (_, i) => ({
  id: `2027-${String(i + 1).padStart(2, "0")}`,
  theme: MONTH_TOPICS[i] || "",
  practices: i === 0 ? JANUARY : [],
}));

export const CALL = "Общий созвон";
// События живут в базе, их правят в админке. Дни выхода уроков календарь добавляет сам
export const EVENT_TYPES = [CALL, "Эфир", "Урок", "Анонс", "Спринт"] as const;

// С этого дня новые блоки и уроки попадают в «Новое» с датой. Всё, что перенесли раньше, новым не считается
export const NEWS_FROM = "2027-01-01T00:00:00+03:00";
export const NEWS_DAYS = 30; // столько дней материал остаётся новым

/* ── Рейтинг месяца: баллы, потолки и подарки правятся здесь ─────── */
// Обычный месяц: до 100 баллов, спринт добавляет до 50. Новых уроков в месяц выходит 3–4, поэтому главный вклад даёт дело, а не просмотр.
// Баллы за уроки, заметки и статьи лежат в XP (gamification.ts), за спринт в SPRINT_XP
export const DEED_XP = { goal: 5, practice: 5, review: 15 };
export const PEOPLE_XP = { question: 5, tip: 3 };
// Потолок каждого направления за месяц: одним только просмотром или одним только чатом рейтинг не выиграть
export const CAPS = { study: 40, deed: 40, people: 20, sprint: 50 };
export type Part = keyof typeof CAPS;
export const PARTS: Record<Part, string> = { study: "Учёба", deed: "Дело", people: "Комьюнити", sprint: "Спринт" };
export const FRESH_CAP = 30;    // учёба: за новинки не больше этого в месяц
export const BASE_CAP = 10;     // учёба: за старые материалы и заметки вместе. Вдвоём с FRESH_CAP дают CAPS.study
export const ANSWER = { min: 30, max: 1000 }; // ответ к практике и рассказ об итоге месяца
export const REVIEW_FROM = 25;  // с этого числа открыт итог месяца, закрывается вместе с месяцем
export const ACTIVE_FROM = 30;  // столько баллов за месяц делают его активным
export const MONTH_GIFTS = [
  { from: ACTIVE_FROM, title: "Знак активного месяца", note: "Остаётся в вашем годе навсегда" },
  { from: 50, title: "Вопрос вне очереди", note: "Разберём его первым на созвоне комьюнити" },
  { from: 70, title: "Разбор вашей цели", note: "Коротко разберём её на созвоне комьюнити" },
];
export const FIRST_MONTH = "2027-01";  // с этого месяца идёт рейтинг, прошлого месяца для роста у него ещё нет
export const START_DAYS = 14;          // «Лучший старт» считаем за столько первых дней первого месяца
export const BOOK_FRESH = 2;           // меньше пройденных новинок за месяц: книгу не вручаем
export const BOOK_PAUSE = "3 месяца";  // одному человеку книга не чаще
export const booksOf = (month: string) => [
  { key: "top", title: "Первое место", note: "больше всех баллов за месяц" },
  month === FIRST_MONTH
    ? { key: "rise", title: "Лучший старт", note: `больше всех баллов за первые ${START_DAYS} дней` }
    : { key: "rise", title: "Рост месяца", note: "сильнее всех прибавил к прошлому месяцу" },
  { key: "goal", title: "Цель месяца", note: "сильнее всех продвинулся к своей цели" },
];

export interface RatingRow { id: number; name: string; photo: string; mine: boolean; team: boolean; place: number | null; points: number; lessons: number; notes: number; study: number; deed: number; people: number; sprint: number }
export interface RatingState {
  month: string; prev: string;
  lists: Record<"month" | "prev" | "all", RatingRow[]>;
  idle: Record<"month" | "prev" | "all", number>; // сколько участников ещё без баллов
  mine: Record<string, number>; // мои баллы по месяцам
  rise: Record<"month" | "prev", { name: string; plus: number } | null>; // кто сейчас претендует на книгу за рост, без первого места
}
// ai: совет написал Claude, иначе он собран по правилам из тех же показателей
export interface Advice { ai: boolean; text: string; steps: string[] }

/* ── Спринты: даты и подарок правятся здесь ──────────────────────── */
export interface Sprint { id: string; title: string; start: string; end: string; team?: boolean } // team — виден только команде
export const SPRINTS: Sprint[] = [
  { id: "2027-02", title: "Спринт февраля", start: "2027-02-01", end: "2027-02-21" },
  { id: "2027-04", title: "Спринт апреля", start: "2027-04-01", end: "2027-04-21" },
  { id: "2027-06", title: "Спринт июня", start: "2027-06-01", end: "2027-06-21" },
];
// Окна по московскому времени. Не заполнил в своё окно: блок закрывается без баллов
export const PLAN_FROM_HOUR = 6, PLAN_UNTIL_HOUR = 11, REPORT_FROM_HOUR = 19, REPORT_UNTIL_HOUR = 24;
// Отчёт и итог приносят одинаково при любом исходе: за честное «не вышло» баллы не снимаем
export const SPRINT_XP = { plan: 1, report: 1, streak: 1, finish: 1 }; // за 21 день без пропусков ровно 50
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
export const TIP = { min: 10, max: 2000, day: 10 }; // day: сколько записей можно добавить за сутки
export interface ChatTip { id: number; text: string; at: string; name: string; photo: string; mine: boolean; can: boolean } // can: можно удалить
export type TipsState = ChatTip[];
export const CHATS = [
  { key: "general", title: "Общий чат", note: "Вопросы, знакомства, обсуждения" },
  { key: "women", title: "Женский чат", note: "Только для участниц" },
] as const;
// Ссылка на топик: туда ведёт «Обсудить в чате». Пока её нет, кнопка открывает общий чат
export const MANAGER = "lamro1s"; // менеджер комьюнити в Telegram
export const CHAT_LINKS = [...CHATS, { key: "discuss", title: "Топик для обсуждений", note: "" }] as const;
export type ChatLinks = Record<string, string>;
export const GOAL_MAX = 160;
// Цель раскладывают по шагам: результат, как проверить и к какому числу, задачи по неделям
export interface GoalTask { text: string; week: number; done: boolean } // week: 0–3
export interface Answer { text: string; at: string }
// answers: ответы к практикам месяца по номеру недели, review: рассказ об итоге месяца
export interface GoalPlan { measure: string; by: string; tasks: GoalTask[]; answers?: Record<string, Answer>; review?: Answer & { outcome: Outcome } }
export const reviewOpen = (month: string, today: string) => today >= `${month}-${REVIEW_FROM}` && today <= monthEnd(month);
export const GOAL_TASKS = { max: 20, length: 120 };

/* ── Аналитика в админке ─────────────────────────────────────────── */
export interface LessonPlace { title: string; item: string; position: string; share: number; at: string } // share: просмотрено, %
export interface MemberStat {
  id: number; name: string; photo: string; job: string; username: string; team: boolean; level: number; joined: string;
  last: string | null; lessons: number; notes: number; points: number; month: number; fresh: number; // fresh: новинок пройдено за месяц
  plus: number; parts: Record<"month" | "points", Record<Part, number>>; // plus: рост к прошлому месяцу, parts: баллы по направлениям
  stopped: LessonPlace | null; goal: string; tasks: [number, number]; // где остановился, цель на этот месяц и сколько задач сделано из всех
}
export interface MemberDetails extends MemberStat {
  profile: MemberProfile; goals: Record<string, string>; plans: Record<string, GoalPlan>; practices: Record<string, number[]>;
  months: { month: string; points: number }[];
  courses: { title: string; done: number; total: number }[];
  open: LessonPlace[]; done: LessonPlace[]; written: (LessonPlace & { text: string })[];
  questions: { date: string; text: string }[];
  sprints: { title: string; goal: string; weeks: string[]; outcome: Outcome | null; points: number; days: SprintDay[] }[];
}
export interface StatsState {
  windows?: { days: number; active: number; joined: number; passed: number; previous: number; bars: number[] }[];
  completions?: Record<string,number>;
  members: MemberStat[]; active7: number; active30: number;
  lessons: number; notes: number; questions: number; goals: number;
  weeks: number[];
  courses: { title: string; learners: number; started: number; done: number }[];
  stuck: { title: string; item: string; people: number }[];
  sprint: { title: string; start: string; running: boolean; people: number; plans: number; reports: number } | null;
}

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
// Практики открываются по понедельникам, первая в неделю, где начинается месяц: для января это 28 декабря, 4, 11 и 18 января
export const opensOn = (month: string, week: number) => {
  const first = new Date(`${month}-01T00:00:00Z`);
  first.setUTCDate(1 - ((first.getUTCDay() + 6) % 7) + week * 7);
  return first.toISOString().slice(0, 10);
};

export const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), monthNo(month), 0)).toISOString().slice(0, 10);
// Недели месяца для задач: 1–7, 8–14, 15–21 и всё остальное
export const goalWeeks = (month: string) => [1, 8, 15, 22].map((d, i) => `${d}–${i < 3 ? d + 6 : Number(monthEnd(month).slice(8))} ${MONTHS_OF[monthNo(month) - 1]}`);
export const goalWeek = (month: string, today: string) => (today < month ? 0 : Math.min(3, Math.floor((Number(today.slice(8)) - 1) / 7)));

/* Окно, когда каждый ставит цель: заметный призыв на главной. Позже цель тоже можно поставить */
export const GOAL_CALL = { from: "2026-12-28", until: "2027-01-01" };

// Как идёт цель: к сегодняшнему дню должны быть закрыты задачи прошедших недель
export function goalPace(plan: GoalPlan | undefined, month: string, today: string) {
  const tasks = plan?.tasks || [], started = today >= `${month}-01`, over = today > monthEnd(month), week = goalWeek(month, today);
  const done = tasks.filter((t) => t.done).length;
  const due = started ? tasks.filter((t) => over || t.week < week) : [];
  return {
    started, all: tasks.length, done, due: due.length,
    late: due.filter((t) => !t.done),
    now: started && !over ? tasks.filter((t) => t.week === week && !t.done) : [],
  };
}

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

/* ── Подписка ── */
// Цены показываем на витрине, сама оплата проходит в Tribute: при смене цены там поправить и здесь
// При переезде в другой бот меняется только эта ссылка и ключ BOT_TOKEN: оплаты привязаны к человеку, а не к боту
export const APP_LINK = "https://t.me/mntrcomm_bot/mntr";
export const JOIN_LINK = "https://t.me/tribute/app?startapp=soqg";
// Участникам воркшопа: та же подписка, пробный период включён в ней самой. Вход: t.me/mntrcomm_bot?start=workshop
// Ссылки s1hSp и s1hSZ не возвращать: эти подписки в Tribute удалены
export const WORKSHOP = { link: JOIN_LINK, days: 7 };
export const TARIFFS = [
  { period: "monthly", title: "1 месяц", months: 1, price: 970 },
  { period: "quarterly", title: "3 месяца", months: 3, price: 1990 },
  { period: "halfyearly", title: "6 месяцев", months: 6, price: 3900 },
] as const;
// События из Tribute, новые сверху
export interface Payment {
  id: number; kind: "new" | "renewed" | "cancelled"; user: number; member: number | null; name: string; username: string;
  subscription: string; period: string; type: string; amount: number; currency: string; until: string | null; at: string;
}
// Анонс 7 бесплатных дней. По какой ссылке человек пришёл, Tribute не сообщает, поэтому новых узнаём по дате:
// первое событие это новая подписка после анонса или пробный период. Остальные были на подписке раньше
export const PROMO_FROM = "2026-12-31T16:00:00+03:00";
export const cameByPromo = (events: { kind: string; type: string; at: string }[]) => {
  const first = events.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? b : a));
  return first.kind === "new" && (first.type === "trial" || Date.parse(first.at) >= Date.parse(PROMO_FROM));
};
// Кто в комьюнити сейчас. unseen: в чате, но оплаты с 1 декабря нет, платили раньше. chat: сколько людей в главном чате по данным Telegram
export interface BaseState { old: { paid: number; unseen: number }; promo: { came: number; trial: number; paid: number; left: number }; chat: number | null }
// Доступ, выданный вручную в админке. until: последний день включительно. user пуст, пока человек с этим @username не вошёл
export interface Grant { id: number; user: number | null; username: string; name: string; until: string; note: string }
// Кому выдать: @username, ссылка t.me/username или номер аккаунта цифрами
export function parseWho(v: unknown): { user_id: number } | { username: string } | null {
  const s = typeof v === "string" ? v.trim().replace(/^(https?:\/\/)?t\.me\//i, "").replace(/^@/, "") : "";
  if (/^\d{4,15}$/.test(s)) return { user_id: Number(s) };
  return /^[a-z][a-z0-9_]{3,31}$/i.test(s) ? { username: s.toLowerCase() } : null;
}

// Список людей: через пробел, запятую или с новой строки
export const splitWho = (v: string) => [...new Set(v.replace(/@\s+/g, "@").split(/[\s,;]+/).filter(Boolean))];
export const GRANT_MAX = 200;
// Тот же день через n месяцев: 31 января плюс месяц это 28 февраля
export const addMonths = (d: string, n: number) => {
  const [y, mo, dd] = d.split("-").map(Number), last = new Date(Date.UTC(y, mo + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, mo - 1 + n, Math.min(dd, last))).toISOString().slice(0, 10);
};
// inChat: состоит ли покупатель в главном чате сейчас, по номеру аккаунта. Кого проверить не удалось, того здесь нет
export interface PaymentsState { connected: boolean; list: Payment[]; inChat: Record<number, boolean> }
// Бот, который встречает людей. other: какой сервис отвечает за бота сейчас, если не мы
export interface BotState { key: boolean; open: boolean; name: string; on: boolean; other: string }
// Кто нажал «Старт». Один человек по двум ссылкам: две записи. source пусто: обычная ссылка
export interface BotVisit { user: number; source: string; username: string; name: string; at: string; opened: boolean; pay: boolean; access: "" | "paid" | "trial" | "grant" }
export interface FunnelState { visits: BotVisit[]; sales: { user: number; source: string; amount: number; at: string }[]; links: { source: string; title: string }[] }
// Ссылки воркшопа начинаются с этой метки: workshop, workshop-instagram. По ним открываются 7 бесплатных дней
export const isWorkshopSource = (source: string) => /^workshop(-|$)/.test(source);
// Рассылка через бот. audience: all, paid, unpaid или s:метка ссылки. wait: сколько секунд попросил подождать Telegram
export interface Broadcast { id: string; text: string; photo: string | null; button: "" | "open" | "free"; audience: string; at: string; sent: number; failed: number; left: number }
export interface BroadcastState { list: Broadcast[]; sizes: Record<string, number>; wait: number }
export const TEXT_MAX = 4096, CAPTION_MAX = 1024; // пределы Telegram: просто текст и текст под картинкой
export const plainText = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1");
// Кому бот показал новую версию до открытия
export interface BotPreview { list: { who: string; ok: boolean }[] }
