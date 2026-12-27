import type { Lesson, LibraryItem } from "@/lib/types";

/*
  Курс «Коран с нуля | Таджвид». В базе каждый файл это отдельная строка: видео урока, листы домашнего задания,
  чтение, иллюстрации. Участник видит урок целиком, а его файлы внутри. Админка по-прежнему видит каждую строку.
*/
const TAJWID = 692;
export const splitsHomework = (messageId: number) => messageId === TAJWID;
// Пока в этом курсе нет баллов: уроки только отмечают пройденными. Чтобы вернуть баллы, уберите курс отсюда
export const noPoints = (messageId: number) => messageId === TAJWID;

export const BOOK = "Учебник";
const PART = /^(домаш|чтение|прочитать|иллюстрац|на этой странице|видео к материалу|сура\s|голосовое|основн)/i;
const EXTRA = /^(иллюстрац|видео к материалу|голосовое|основн)/i;
const LESSON_NO = /^урок\s*№?\s*(\d+)/i;
const PART_OF = /(?:задани\S*|урок\S*)\s*№?\s*(\d+)/i; // «Домашнее задание №5», «Чтение задания к уроку №5»

// Подписи «Урок 5», «Учебник», «Махрадж» и к какому уроку относится файл. Ключи и порядок строк не меняются
export function markParts(lessons: Lesson[], removed = new Set<string>()): Lesson[] {
  const byNo = new Map<number, string>();
  let no = 0, last: string | null = null;
  const marked = lessons.map((l) => {
    if (last && (l.media || PART.test(l.title))) return { ...l, parent: last };
    last = l.key;
    if (/^махрадж/i.test(l.title)) return { ...l, label: "Махрадж" };
    if (l.kind === "document" && /учебник/i.test(l.title)) return { ...l, label: BOOK };
    no = Number(l.title.match(LESSON_NO)?.[1]) || no + 1;
    if (!removed.has(l.key) || !byNo.has(no)) byNo.set(no, l.key); // удалённый урок не забирает файлы у живого
    return { ...l, label: `Урок ${no}` };
  });
  // Номер в названии важнее места: задание, добавленное в админке в конец, попадает к своему уроку
  return marked.map((l) => (l.parent ? { ...l, parent: byNo.get(Number(l.title.match(PART_OF)?.[1])) ?? l.parent } : l));
}

// Для участника: файлы урока лежат внутри урока, в списке и в счёте остаются только сами уроки
export function groupParts(item: LibraryItem): LibraryItem {
  if (!item.lessons.some((l) => l.parent)) return item;
  const lessons = item.lessons.filter((l) => !l.parent).map((l) => ({ ...l, parts: item.lessons.filter((p) => p.parent === l.key) }));
  return { ...item, lessons, totalDuration: lessons.reduce((s, l) => s + (l.duration || 0), 0) };
}

export const lessonName = (l: Lesson, title = "Урок") => l.label ?? `${title} ${l.position}`;
const numbered = (l: Lesson) => !l.label || /\d/.test(l.label);
// Учебник и махрадж в число уроков не входят, чтобы оно совпадало с номером последнего урока
export const lessonCount = (i: LibraryItem) => i.lessons.filter((l) => !l.parent && numbered(l)).length;
export const isExtra = (l: Lesson) => EXTRA.test(l.title);
// Обычный лист задания: в уроке такие листы просто нумеруются подряд
export const isSheet = (l: Lesson) => l.media === "image" && /^(домашнее задание|прочитать)/i.test(l.title);
// Текст задания, пока его не написали в новом редакторе: подписи к листам
export const partsText = (list: Lesson[]) =>
  [...new Set(list.filter((l) => !isExtra(l)).map((l) => l.description?.trim()).filter(Boolean))].join("\n\n");

// Внутри урока его номер уже виден: «Домашнее задание №5, лист 2» → «Лист 2»
export function partName(title: string): string {
  const hw = title.match(/^домашнее задание\s*№?\s*\d*(\.\d+)?(?:\s*,\s*лист\s*(\d+))?$/i);
  if (hw) return `${hw[1] ? "Дополнительно, лист" : "Лист"} ${hw[2] || 1}`;
  if (/^на этой странице/i.test(title)) return "На этой странице проверяйте себя";
  return title.replace(/^иллюстрация к уроку/i, "Иллюстрация");
}
