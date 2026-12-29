"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, initData } from "@/lib/client";
import type { LibraryItem } from "@/lib/types";
import { moscowToday, type CommunityEvent, type CommunityState, type GoalPlan, type MemberCard, type MemberProfile, type Outcome } from "@/lib/community";

export type ProfileForm = MemberProfile & { consent: boolean };

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (process.env.NODE_ENV === "development" && !initData() && location.pathname === "/next") return (await import("@/lib/community-demo")).demo(method, path, body);
  const r = await api(`/api/community/${path}`, { method, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "server");
  return j as T;
}

export const errorText = (e: unknown) =>
  ({
    answer: "Напишите пару предложений, от 30 знаков",
    over: "Месяц закончился, его баллы уже закрыты",
    early: "Эта практика ещё не открылась",
    auth: "Закройте приложение и откройте его из бота заново",
    member: "Приложение доступно только участникам MNTR",
    profile: "Сначала заполните анкету",
    short: "Напишите чуть подробнее, хотя бы 10 знаков",
    closed: "Это время уже прошло или ещё не наступило",
    items: "Запишите хотя бы один пункт",
    tips: "Сегодня вы уже добавили десять записей, продолжите завтра",
    many: "К одному созвону можно задать до пяти вопросов",
    url: "Ссылка должна начинаться с https://",
    who: "Укажите @username или ID цифрами, не больше 200 человек сразу",
    until: "Выберите дату",
    past: "Эта дата уже прошла. Выберите сегодняшнюю или позже",
    fields: "Заполните название, тип и дату",
    link: "Нужна ссылка вида https://t.me/…",
    stale: "Начался новый день. Откройте экран заново",
  })[(e as Error)?.message] || "Не получилось сохранить. Проверьте интернет и повторите.";

// loading → ready; off — не узнали, есть ли анкета: без неё дальше не пускаем, предлагаем повторить
export type CommunityStatus = "loading" | "ready" | "off";

export function useCommunity(enabled: boolean) {
  const [status, setStatus] = useState<CommunityStatus>("loading");
  const [state, setState] = useState<CommunityState>(() => ({ today: moscowToday(), username: "", profile: null, done: {}, goals: {}, plans: {}, level: 0 }));
  const [people, setPeople] = useState<MemberCard[] | null>(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const busy = useRef(false);

  const loadPeople = useCallback(() => {
    setPeopleFailed(false);
    call<{ members: MemberCard[] }>("GET", "members").then((r) => setPeople(r.members)).catch(() => setPeopleFailed(true));
  }, []);

  const load = useCallback(() => {
    call<CommunityState>("GET", "state")
      .then((s) => { setState(s); setStatus("ready"); loadPeople(); })
      .catch(() => { setStatus("off"); setPeopleFailed(true); });
  }, [loadPeople]);
  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  const retry = useCallback(() => { setStatus("loading"); load(); }, [load]);

  // Одно сохранение за раз; null — уже идет предыдущее
  const change = useCallback(async (method: string, path: string, body?: unknown) => {
    if (busy.current) return null;
    busy.current = true;
    try {
      const s = await call<CommunityState>(method, path, body);
      setState(s);
      loadPeople();
      return s;
    } finally {
      busy.current = false;
    }
  }, [loadPeople]);

  return {
    status, state, people, peopleFailed, loadPeople, retry,
    mark: useCallback((month: string, week: number, done: boolean, text?: string) => change("POST", "practice", { month, week, done, text }), [change]),
    saveReview: useCallback((month: string, review: { text: string; outcome: Outcome }) => change("POST", "goal", { month, review }), [change]),
    saveGoal: useCallback((month: string, text: string, plan?: GoalPlan) => change("POST", "goal", { month, text, plan }), [change]),
    saveProfile: useCallback((form: ProfileForm) => change("PUT", "profile", form), [change]),
    removeProfile: useCallback(() => change("DELETE", "profile"), [change]),
  };
}
// Данные отдельного экрана: рейтинг, спринт. send отправляет запись и сразу показывает новое состояние
export function useCommunityData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    call<T>("GET", path).then((d) => { setData(d); setFailed(false); }).catch(() => setFailed(true));
  }, [path]);
  useEffect(() => {
    load();
    // Те же данные могут быть на экране под текущим: после записи обновляем и его
    const sync = (e: Event) => setData((e as CustomEvent<T>).detail);
    window.addEventListener(`mntr:${path}`, sync);
    return () => window.removeEventListener(`mntr:${path}`, sync);
  }, [load, path]);
  const send = useCallback(async (body: unknown) => {
    window.dispatchEvent(new CustomEvent(`mntr:${path}`, { detail: await call<T>("POST", path, body) }));
  }, [path]);
  return { data, failed, load, send };
}
// События календаря вместе с днями, когда выйдут запланированные уроки
export function useEvents(items: LibraryItem[]): CommunityEvent[] {
  const { data } = useCommunityData<CommunityEvent[]>("events");
  return useMemo(() => {
    const lessons = items.flatMap((i) => i.lessons.filter((l) => l.releaseOn).map((l): CommunityEvent => (
      { id: -(i.id * 1000 + l.position), date: l.releaseOn!, time: "", type: "Урок", title: l.title, note: i.title, url: "", call: false,
        lesson: l.playable || l.kind === "text" ? { item: i.id, key: l.key } : undefined }
    )));
    return [...(data || []), ...lessons].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }, [data, items]);
}
export type Community = ReturnType<typeof useCommunity>;
