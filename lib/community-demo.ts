// Только для разработки вне Telegram: отвечает вместо сервера, всё забывается при перезагрузке
import { levelFor, type CommunityState, type GoalPlan, type MemberCard, type MemberProfile } from "@/lib/community";

const others: MemberCard[] = ([
  ["Маркетолог", "Маркетинг", "Как запустить продажи?", "Упаковать продукт, разобрать воронку", 4],
  ["Финансист", "Финансы", "Куда уходят деньги?", "Собрать бюджет и финмодель", 3],
  ["Разработчик", "IT и ИИ", "Как собрать бота?", "Сделать сайт, бота или мини-апп", 2],
  ["Нутрициолог", "Здоровье", "Где взять энергию?", "Наладить режим и питание", 1],
] as const).map(([job, sphere, question, help, level], i) => ({
  id: 100 + i, name: `Участник ${i + 1}`, job, spheres: [sphere], question, help, exp: "", ways: ["Ответить в чате", "Созвон 20 минут"],
  seek: ["Партнёра"], now: "Открыт к вопросам", level, city: "Город", project: "", username: "", photo: "", mine: false,
}));

let profile: MemberProfile | null = null;
let done: Record<string, number[]> = {};
let goals: Record<string, string> = {};
let plans: Record<string, GoalPlan> = {};

const state = (): CommunityState => structuredClone({ today: "2027-01-22", username: "ваш_ник", profile, done, goals, plans, level: profile ? levelFor(done, false) : 0 });

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function demo(method: string, path: string, b?: any): Promise<any> {
  if (path === "rating" || path === "sprint") throw new Error("server"); // баллы считает только сервер
  if (path === "questions") return { team: false, list: [] };
  if (path === "chats") return {};
  if (path === "events" || path === "tips") return [];
  if (path === "goal" && b.review) plans = { ...plans, [b.month]: { ...(plans[b.month] || { measure: "", by: "", tasks: [] }), review: { ...b.review, at: "2027-01-22T09:00:00Z" } } };
  else if (path === "goal") { goals = { ...goals, [b.month]: b.text }; if (b.plan) plans = { ...plans, [b.month]: b.plan }; }
  if (path === "members") {
    if (!profile) return { members: others };
    const { goal: _goal, show, ...p } = profile;
    void _goal;
    const mine: MemberCard = { ...p, id: 1, level: levelFor(done, false), username: "", photo: "", mine: true,
      city: show.includes("Город") ? p.city : "", project: show.includes("Проект") ? p.project : "" };
    return { members: [mine, ...others] };
  }
  if (path === "profile") {
    if (method === "DELETE") { profile = null; done = {}; goals = {}; plans = {}; }
    else { const { consent: _consent, ...p } = structuredClone(b); void _consent; profile = p; }
  }
  if (path === "practice") {
    const cur = new Set(done[b.month] || []);
    if (b.done) cur.add(b.week); else cur.delete(b.week);
    done = { ...done, [b.month]: [...cur].sort() };
  }
  return state();
}
