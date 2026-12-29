import { stripEmoji } from "@/lib/text";
import type { Lesson, LibraryItem } from "@/lib/types";

/*
  Курс «Коран с нуля | Таджвид». В базе каждый файл это отдельная строка: видео урока, листы домашнего задания,
  чтение, иллюстрации. Участник видит урок целиком, а его файлы внутри. Админка по-прежнему видит каждую строку.
*/
const TAJWID = 692;
export const splitsHomework = (messageId: number) => messageId === TAJWID;
// Пока в этом курсе нет баллов: уроки только отмечают пройденными. Чтобы вернуть баллы, уберите курс отсюда
export const noPoints = (messageId: number) => messageId === TAJWID;

// Во всех остальных курсах вместо домашнего задания комментарий и материалы к уроку.
// В Маркетинге и Фундаменте загружают только видео и PDF
export const videoAndPdf = (topic: string | null) => topic === "marketing" || topic === "foundation";

// Справочные материалы: их просто читают, отмечать нечего, в счёт курса и баллы они не входят
const REFERENCE = new Set([144]); // «Список литературы на тему финансовой грамотности»
export const isReference = (l: Lesson) => REFERENCE.has(l.lessonId ?? 0);
export const toPass = (lessons: Lesson[]) => lessons.filter((l) => !isReference(l));
// Можно отметить сразу, без записи главной мысли
const JUST_MARK = new Set([145]); // «Таблица доходов»
export const justMark = (l: Lesson) => JUST_MARK.has(l.lessonId ?? 0);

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

// Имя урока в сохранённом порядке: id, а у места без файла минус его номер. Когда файл загрузят, место узнаётся по номеру
const slotOf = (l: Lesson) => -Number(l.key.split(":")[1]);
export const orderId = (l: Lesson) => l.lessonId ?? slotOf(l);

// Порядок из админки. Урок переезжает вместе со своими файлами, новые уроки встают в конец. Ключи не меняются
export function inPlace(lessons: Lesson[], order?: number[] | null): Lesson[] {
  if (!order?.length) return lessons;
  const at = new Map(order.map((id, i) => [Number(id), i]));
  // У перенесённого урока номер места из прежнего курса: здесь он ничего не значит
  const place = (l: Lesson) => at.get(orderId(l)) ?? (l.moved ? undefined : at.get(slotOf(l))) ?? order.length;
  const heads = lessons.filter((l) => !l.parent).sort((a, b) => place(a) - place(b));

  // Раздел остаётся цельным: урок, попавший между уроками другого раздела, становится его частью
  const main = new Map<string | null, [start: number, size: number]>();
  for (let i = 0, end = 0; i < heads.length; i = end) {
    while (end < heads.length && heads[end].module === heads[i].module) end++;
    if (end - i > (main.get(heads[i].module)?.[1] ?? 0)) main.set(heads[i].module, [i, end - i]);
  }
  const home = heads.map((l, i) => { const [start, size] = main.get(l.module)!; return i >= start && i < start + size; });
  // Номера пересчитываем, только если сами уроки поменялись местами: после удаления соседа номер у урока прежний
  const counted = (l: Lesson) => !!l.label?.startsWith("Урок");
  const was = lessons.filter((l) => !l.parent && counted(l)), renumber = heads.filter(counted).some((l, i) => l !== was[i]);
  let no = 0, part = heads[home.indexOf(true)]?.module ?? null;
  return heads.flatMap((l, i) => {
    if (home[i]) part = l.module;
    const fresh = renumber && counted(l);
    if (fresh) no = Number(l.title.match(LESSON_NO)?.[1]) || no + 1;
    return [{ ...l, module: part, ...(fresh ? { label: `Урок ${no}` } : {}) }, ...lessons.filter((p) => p.parent === l.key)];
  });
}

// Для участника: файлы урока лежат внутри урока, в списке и в счёте остаются только сами уроки
export function groupParts(item: LibraryItem): LibraryItem {
  if (!item.lessons.some((l) => l.parent)) return item;
  const lessons = item.lessons.filter((l) => !l.parent).map((l) => ({ ...l, parts: item.lessons.filter((p) => p.parent === l.key) }));
  return { ...item, lessons, totalDuration: lessons.reduce((s, l) => s + (l.duration || 0), 0) };
}

// Уроки, перенесённые сюда из других курсов: встают в конец, в последний раздел, а в курсе с номерами продолжают счёт
export function welcomeMoved(lessons: Lesson[], moved: Lesson[], messageId: number): Lesson[] {
  if (!moved.length) return lessons;
  const heads = lessons.filter((l) => !l.parent), section = heads.at(-1)?.module ?? null;
  let no = Math.max(0, ...heads.map((l) => Number(l.label?.match(/^Урок (\d+)/)?.[1]) || 0));
  return [...lessons, ...moved.map((l) => ({
    ...l, postMessageId: messageId, moved: true, module: section,
    label: splitsHomework(messageId) && !l.parent ? `Урок ${++no}` : undefined,
  }))];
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

// Описание под уроком в списке: первые строки без ссылок, тайм-кодов и слов вроде «Содержание урока:»
export function teaser(l: Lesson): string {
  return (l.description || "")
    .replace(/https?:\/\/\S+/g, "")
    .split("\n")
    .map((x) => stripEmoji(x).replace(/^([—\-–•·]|\d{1,2}[.)])\s*/, "").replace(/\s*[.;,]$/, ""))
    .filter((x) => /[a-zа-яё]{2}/i.test(x) && !/:$/.test(x) && !/\d:\d\d/.test(x) && x.toLowerCase() !== l.title.toLowerCase())
    .slice(0, 3)
    .join(". ")
    .slice(0, 220);
}
