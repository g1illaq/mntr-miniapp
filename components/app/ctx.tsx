"use client";

import { createContext, useContext } from "react";
import type { Lesson, LibraryItem, LessonState, ProgressState } from "@/lib/types";
import type { Achievement, Activity, News } from "@/lib/gamification";
import type { GoalPlan, Outcome, Topic } from "@/lib/community";
import type { Community } from "@/lib/community-client";

export type Tab = "home" | "calendar" | "materials" | "people" | "me";
export type Route =
  | { type: "item"; id: number }
  | { type: "lesson"; id: number; key: string }
  | { type: "notes" | "library" | "path" | "remove" | "rating" | "sprint" | "about" | "tips" | "chats" }
  | { type: "goal"; step?: number; review?: boolean }
  | { type: "topic"; key: Topic; chat?: boolean }
  | { type: "bonus"; key: string }
  | { type: "admin"; post?: number; topic?: Topic; chat?: boolean; member?: number }
  | { type: "person"; id: number }
  | { type: "file"; src: string; name: string; kind: "pdf" | "image" };
export interface LibraryFilter { kind: string; status: string; query: string }

export interface AppCtx {
  user: { id: number | null; firstName: string; photo: string | null };
  items: LibraryItem[]; // как видит участник: домашние задания внутри уроков
  files: LibraryItem[]; // для админки: каждый файл отдельной строкой
  loading: boolean;
  error: string | null;
  progress: ProgressState;
  acts: Activity[];
  stats: { streak: number; best: number; week: number; xp: number; level: ReturnType<typeof import("@/lib/gamification").levelOf>; lessonsDone: number };
  badges: Achievement[];
  news: News[];
  newIds: Set<number>;
  tab: Tab;
  setTab: (t: Tab) => void;
  libraryFilter: LibraryFilter;
  setLibraryFilter: (f: Partial<LibraryFilter>) => void;
  push: (r: Route) => void;
  pop: () => void;
  depth: number; // сколько экранов курса и урока открыто друг над другом
  openLesson: (item: LibraryItem, lesson: Lesson) => void;
  admin: boolean;
  reload: () => Promise<void>; // перечитать материалы после правок в админке
  completeLesson: (item: LibraryItem, lesson: Lesson, patch?: Partial<LessonState>) => void;
  resetLesson: (lesson: Lesson) => void;
  touchLesson: (lesson: Lesson, patch: Partial<LessonState>, sync?: boolean) => void;
  setArticleDone: (item: LibraryItem, done: boolean) => void;
  toggleSaved: (id: number) => void;
  community: Community;
  markPractice: (month: string, week: number, done: boolean, text?: string) => Promise<boolean>; // text: ответ, без него практика не засчитывается
  saveReview: (month: string, review: { text: string; outcome: Outcome }) => Promise<boolean>;
  room: number; // сколько баллов за заметки и старые материалы ещё можно получить в этом месяце
  setGoal: (month: string, text: string, plan?: GoalPlan) => Promise<boolean>; // false: не сохранилось
  editProfile: () => void;
  removeProfile: () => void;
  openCalendar: (day?: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

export const KIND_LABEL: Record<string, string> = { course: "Курс", collection: "Подборка", video: "Видео", article: "Статья", promo: "Для участников" };

// В курсе — уроки, в подборке — материалы
export const unit = (kind: string) =>
  kind === "collection"
    ? { one: "материал", few: "материала", many: "материалов", Title: "Материал", list: "Материалы" }
    : { one: "урок", few: "урока", many: "уроков", Title: "Урок", list: "Уроки" };

export const TAG_LABEL: Record<string, string> = {
  финансы: "Финансы", саморазвитие: "Саморазвитие", softskills: "Soft skills", hardskills: "Hard skills",
  эффективность: "Эффективность", здоровье: "Здоровье", биохакинг: "Биохакинг", образование: "Образование",
  digital: "Digital и ИИ", библиотека: "Библиотека", разборы: "Разборы", встречи: "Встречи", анонсы: "Анонсы",
  промокоды: "Промокоды", партнеры: "Партнеры", обсуждения: "Обсуждения", религия: "Религия", маркетинг: "Маркетинг",
};
