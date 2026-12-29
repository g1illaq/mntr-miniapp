export type ItemKind = "course" | "collection" | "video" | "article" | "promo";

import type { Clip } from "@/lib/clips";

export interface Lesson {
  key: string;            // "<postMessageId>:<position>" — стабилен и для заглушек, и для реальных уроков
  postMessageId: number;  // курс, в котором урок показан
  moved?: boolean;         // урок перенесён из другого курса, в key остался прежний
  position: number;       // 1..N
  title: string;
  module: string | null;   // раздел курса («Модуль 1. Базовые навыки»)
  description: string | null;
  duration: number | null; // секунды
  thumb: string | null;
  kind: "video" | "document" | "text" | "stub";
  lessonId: number | null; // id в таблице lessons, если урок загружен
  playable: boolean;       // можно смотреть прямо в приложении
  external: boolean;       // видео по ссылке: просмотр не отследить, отмечают вручную
  tgLink: string | null;
  releaseOn: string | null; // когда выйдет, если урока ещё нет
  publishedAt: string | null; // когда урок стало можно открыть
  media?: "image" | "audio" | null; // что внутри файла, если это не документ
  label?: string;          // подпись вместо «Урок N» по месту в списке
  parent?: string;         // ключ урока, внутри которого лежит этот файл
  clips?: Clip[];          // второе и следующие видео урока, duration урока это сумма всех
  parts?: Lesson[];        // файлы внутри урока: домашнее задание, чтение, иллюстрации
}

export interface LibraryItem {
  id: number;
  messageId: number;
  kind: ItemKind;
  title: string;
  subtitle: string;
  body: string;
  tags: string[];
  topic: string | null;    // ключ темы из TOPICS
  fromChat: boolean;       // лежит в теме в блоке «Материалы из чата»
  publishedAt: string;
  tgLink: string | null;
  lessons: Lesson[];
  slots?: number;          // сколько мест занято вместе с удалёнными уроками: новый урок встаёт после них
  learners: number;
  totalDuration: number;
  studyMin: number | null; // время на освоение из админки
}

export interface LessonState {
  status: "started" | "completed";
  startedAt: string;
  completedAt: string | null;
  positionSec: number;     // где остановились
  watched?: [number, number][]; // какие куски видео посмотрели
  note: string | null;
}

export interface ProgressState {
  lessons: Record<string, LessonState>;
  posts: Record<string, string>; // postId → когда прочитано
  saved: string[];               // id материалов в избранном
}
