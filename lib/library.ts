import { getServiceClient } from "@/lib/supabase";
import type { ItemKind, Lesson, LibraryItem } from "@/lib/types";
import { stripEmoji } from "@/lib/text";
import { topicOf } from "@/lib/community";
import type { StoredClip } from "@/lib/clips";
import { groupParts, inPlace, isReference, markParts, splitsHomework, welcomeMoved } from "@/lib/lesson-parts";
export { stripEmoji };

export const CHANNEL_ID = -1003555330551;
export const DISCUSSION_GROUP_ID = -1003797823590;
export const UPLOADED = 0; // source_chat_id уроков, добавленных через админку
const CHANNEL_LINK_ID = "3555330551";
// Bot API отдает файлы только до 20 МБ — видео больше загружают в админке файлом или ссылкой
export const MAX_BOT_BYTES = 20 * 1024 * 1024;

interface PostRow {
  id: number;
  message_id: number;
  caption: string | null;
  body: string | null;
  photo_url: string | null;
  hashtags: string[] | null;
  published_at: string;
  hidden?: boolean | null;
  next_only?: boolean;
  topic?: string | null;
  from_chat?: boolean | null;
  title_own?: string | null;
  summary?: string | null;
  body_own?: string | null;
  study_min?: number | null;
  lesson_order?: number[] | null;
}

export interface LessonRow {
  id: number;
  post_message_id: number;
  shown_in?: number | null; // урок перенесли: показываем его в этом курсе
  source_chat_id: number;
  source_msg_id: number;
  kind: string;
  title: string | null;
  description: string | null;
  file_id: string | null;
  storage_path?: string | null;
  video_url?: string | null;
  file_size: number | null;
  duration: number | null;
  thumb_url: string | null;
  mime_type?: string | null;
  position: number | null;
  clips?: StoredClip[] | null;
  hidden: boolean | null;
  release_on?: string | null;
  published_at?: string | null;
  created_at?: string | null;
}

const isHashtagLine = (l: string) => /^(#[\wа-яА-ЯёЁ]+\s*)+$/.test(l.trim());
const isLessonsHint = (l: string) => /(под\s+постом|в\s+комментари[а-я]*\s*$)/i.test(stripEmoji(l));

// «В этом посте будем собирать…» в приложении звучит чужим: здесь это курс, а не пост
const asCourse = (t: string) => t.replace(/В этом посте (?:мы )?будем собирать/gi, "Здесь собираем").replace(/В этом посте (?=собран)/gi, "Здесь ");

function titleOf(caption: string): string {
  for (const line of caption.split("\n")) {
    const t = stripEmoji(line);
    if (t && !isHashtagLine(t)) return t.replace(/[.:]$/, "").slice(0, 110);
  }
  return "Материал из канала";
}

function subtitleOf(caption: string, title: string): string {
  const lines = caption.split("\n").map(stripEmoji).filter(Boolean);
  for (const l of lines) {
    if (l.startsWith(title.slice(0, 20)) || isHashtagLine(l) || isLessonsHint(l)) continue;
    if (/^внутри/i.test(l)) continue;
    return l.length > 170 ? l.slice(0, 167).trimEnd() + "…" : l;
  }
  return "";
}

// План из текста поста, пока сами видео не загружены:
// «⭕️ Модуль 1 | Базовые навыки» + «— нарезка видео» → раздел и его уроки;
// строки-маркеры без подпунктов («👆 Jobs to be done») — сами по себе уроки.
interface Planned { title: string; module: string | null }
const MONTH_PREFIX = /^(январь|февраль|март|апрель|май|июнь|июль|август|сентябрь|октябрь|ноябрь|декабрь)\s*(\d{4})?\s*[:|.—–-]\s*/i;
// «Урок 3.3 | Механика…»: номер экран показывает сам
const LESSON_PREFIX = /^урок\s*[\d.]+\s*[|:—–-]\s*(?=\S)/i;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function plannedLessons(caption: string): Planned[] {
  const lines = caption.split("\n");
  const start = lines.findIndex((l) => /^\s*(внутри|программа|в\s+курсе)/i.test(stripEmoji(l)));
  if (start < 0) return [];
  const out: Planned[] = [];
  let header: string | null = null;
  let headerUsed = false;
  const flush = () => { if (header && !headerUsed) out.push({ title: header, module: null }); };

  for (const raw of lines.slice(start + 1)) {
    if (!raw.trim()) continue;
    if (isLessonsHint(raw) || isHashtagLine(raw)) break;
    const isDash = /^\s*[—\-–•·]/.test(raw);
    const t = stripEmoji(raw).replace(/^([—\-–•·]|\d+[.)])\s*/, "").replace(/\s*\|\s*/g, ". ").trim();
    if (!t) continue;
    if (isDash) {
      out.push({ title: cap(t), module: header });
      headerUsed = true;
    } else {
      flush();
      header = cap(t);
      headerUsed = false;
    }
  }
  flush();
  return out.length >= 2 ? out : [];
}

function cleanBody(caption: string, body: string | null): string {
  const main = caption
    .split("\n")
    .filter((l) => !isHashtagLine(l) && !isLessonsHint(l))
    .join("\n")
    .trim();
  return asCourse([main, body?.trim()].filter(Boolean).join("\n\n"));
}

const postLink = (messageId: number) =>
  messageId > 0 && messageId < 1_000_000 ? `https://t.me/c/${CHANNEL_LINK_ID}/${messageId}` : null;

function lessonLink(postMsg: number, row?: LessonRow): string | null {
  const base = postLink(postMsg);
  if (!base) return null;
  if (!row) return `${base}?thread=${postMsg}`;
  if (row.source_chat_id === UPLOADED) return null;
  if (row.source_chat_id === DISCUSSION_GROUP_ID) return `${base}?comment=${row.source_msg_id}`;
  return postLink(row.source_msg_id);
}

function kindOf(tags: string[], lessons: Lesson[], rows: LessonRow[], caption: string): ItemKind {
  if (tags.some((t) => ["промокоды", "партнеры", "партнёры"].includes(t))) return "promo";
  if (rows.length === 1 && rows[0].source_chat_id !== DISCUSSION_GROUP_ID && !isLessonsHint(caption) && lessons.length === 1 && rows[0].kind === "video") return "video";
  if (lessons.length > 0 || isLessonsHint(caption)) {
    // «Курс», «уроки», «модули» — курс; «будем собирать…», книги, ссылки — подборка
    return /курс|урок|модул/i.test(caption.split("\n").slice(0, 8).join(" ")) ? "course" : "collection";
  }
  return "article";
}

// Есть ли у урока файл или видео, которое откроется прямо в приложении
export const isPlayable = (r: Pick<LessonRow, "video_url" | "storage_path" | "file_id" | "file_size">) =>
  !!(r.video_url || r.storage_path || (r.file_id && (r.file_size ?? 0) <= MAX_BOT_BYTES));

/*
  Складываем загруженные уроки с планом из текста поста.
  position — место, которое урок занял в админке; у импортированных его нет, их порядок — порядок в Telegram.
*/
function arrange(rows: LessonRow[], planned: Planned[]): { row?: LessonRow; plan?: Planned }[] {
  const placed = rows.filter((r) => r.position).sort((a, b) => a.position! - b.position! || a.id - b.id);
  const loose = rows.filter((r) => !r.position).sort((a, b) => a.source_msg_id - b.source_msg_id);

  // Импортирован весь курс (или плана нет): показываем уроки, загруженные вручную встают на свои места
  if (loose.length && (loose.length >= planned.length || !placed.length)) {
    const list = [...loose];
    for (const r of placed) list.splice(Math.min(r.position! - 1, list.length), 0, r);
    return list.map((row, i) => ({ row, plan: list.length === planned.length ? planned[i] : undefined }));
  }
  // Загружена часть уроков: остальные места держит план
  const slots: { row?: LessonRow; plan?: Planned }[] = planned.map((plan) => ({ plan }));
  const extra: LessonRow[] = [];
  for (const r of placed) {
    const slot = slots[r.position! - 1];
    if (slot && !slot.row) slot.row = r; else extra.push(r);
  }
  return [...slots, ...[...extra, ...loose].map((row) => ({ row }))];
}

// PDF из Telegram лежит в видеоуроке, сразу после которого его прислали. PDF после текста (книги, подборки)
// и файл, поставленный в админке отдельным уроком, остаются сами по себе
function markMaterials(lessons: Lesson[], rows: LessonRow[]): Lesson[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const sent = lessons.flatMap((l) => { const r = byId.get(l.lessonId ?? 0); return r && l.kind !== "document" ? [{ key: l.key, kind: l.kind, at: r.source_msg_id }] : []; });
  return lessons.map((l) => {
    const row = byId.get(l.lessonId ?? 0);
    if (!row || row.position || l.kind !== "document" || l.media) return l;
    const home = sent.filter((x) => x.at < row.source_msg_id).sort((a, b) => b.at - a.at)[0];
    return home?.kind === "video" ? { ...l, parent: home.key } : l;
  });
}

interface Laid { all: Lesson[]; here: Lesson[]; away: { to: number; lessons: Lesson[] }[] }
// Уроки курса на своих местах: here остаются в нём, away перенесены в другие курсы вместе со своими файлами
function layOut(post: PostRow, rows: LessonRow[]): Laid {
  const caption = post.caption || "";
  const planned = plannedLessons(caption);
  // Удалённый урок держит своё место, иначе ключи следующих сдвинутся и чужие отметки «пройден» попадут на них
  // То же с перенесённым: место в прежнем курсе остаётся за ним
  const placed = arrange(rows, planned);
  const gone = (row?: LessonRow) => row?.hidden || row?.shown_in;
  const removed = new Set(placed.flatMap(({ row }, i) => (gone(row) ? [`${post.message_id}:${i + 1}`] : [])));
  const all = placed.map(({ row, plan }, i): Lesson => ({
    key: `${post.message_id}:${i + 1}`,
    postMessageId: post.message_id,
    position: i + 1,
    title: (row?.title?.trim() && row.title !== "Урок" ? cap(row.title.trim().replace(LESSON_PREFIX, "")) : plan?.title) || `Урок ${i + 1}`,
    module: plan?.module ?? null,
    description: row?.description ?? null,
    duration: row?.duration ?? null,
    thumb: row?.thumb_url ?? null,
    kind: !row ? "stub" : row.kind === "document" || row.kind === "text" ? row.kind : "video",
    lessonId: row?.id ?? null,
    playable: !!row && isPlayable(row),
    ...(row?.clips?.length ? { clips: row.clips.map(({ name, size, duration }) => ({ name, size, duration })) } : {}),
    external: !!row?.video_url,
    tgLink: lessonLink(post.message_id, row),
    releaseOn: row?.release_on ?? null,
    publishedAt: row?.published_at ?? row?.created_at ?? null,
    media: (row?.mime_type?.match(/^(image|audio)\//)?.[1] as Lesson["media"]) ?? null,
  }));
  // Вместе с уроком уходят и файлы внутри него
  const marked = splitsHomework(post.message_id) ? markParts(all, removed) : markMaterials(all, rows);
  const here = marked.filter((l) => !removed.has(l.key) && !(l.parent && removed.has(l.parent)));
  const away = placed.flatMap(({ row }, i) => (row?.shown_in && !row.hidden ? [{
    to: Number(row.shown_in),
    lessons: [{ ...marked[i], parent: undefined }, ...marked.filter((l) => l.parent === marked[i].key && !removed.has(l.key))],
  }] : []));
  return { all, here, away };
}

export function buildItem(post: PostRow, rows: LessonRow[], learners: number, moved: Lesson[] = [], { all, here }: Laid = layOut(post, rows)): LibraryItem {
  const caption = post.caption || "";
  const raw = titleOf(caption);
  // «Июль: Фундамент…» → «Фундамент…»: месяц остаётся только в календаре
  const title = post.title_own?.trim() || cap(raw.replace(MONTH_PREFIX, ""));
  const tags = (post.hashtags || []).map((h) => h.replace(/^#/, "").toLowerCase());
  const visible = rows.filter((r) => !r.hidden && !r.shown_in);
  const topic = topicOf(post.topic, tags), slides = splitsHomework(post.message_id);
  const lessons = inPlace(welcomeMoved(here, moved, post.message_id), post.lesson_order)
    .map((l, i, list) => ({ ...l, position: slides ? i + 1 : list.slice(0, i + 1).filter((x) => !x.parent && !isReference(x)).length, ...(isReference(l) ? { label: "Материал" } : {}) }));

  return {
    id: post.id,
    messageId: post.message_id,
    // Раздел библиотеки остаётся подборкой, даже пока в него не перенесли ни одной книги
    kind: topic === "library" && (lessons.length || !post.body_own) ? "collection" : kindOf(tags, lessons, visible, caption),
    title,
    subtitle: post.summary ?? asCourse(subtitleOf(caption, raw)),
    body: post.body_own ?? cleanBody(caption, post.body),
    studyMin: post.study_min ?? null,
    tags,
    topic,
    fromChat: !!post.from_chat,
    publishedAt: post.published_at,
    tgLink: postLink(post.message_id),
    lessons,
    slots: all.length,
    learners,
    totalDuration: lessons.reduce((s, l) => s + (l.duration || 0), 0),
  };
}

// Служебные посты (закреп с кнопкой приложения и т.п.) в библиотеку не попадают
function isService(p: PostRow): boolean {
  if (p.next_only) return !!p.hidden;
  const c = p.caption || "";
  return !!p.hidden || c.trim().length < 12 || /mntrcomm_bot\/mntr|мини-?прил/i.test(c);
}

// Библиотека, как её видит участник: по ней считаем прогресс, рейтинг и аналитику
export const loadCourses = async () => (await loadLibrary()).map(groupParts);

export async function loadLibrary(): Promise<LibraryItem[]> {
  const db = getServiceClient();
  const [postsRes, lessonsRes, progressRes, completedRes] = await Promise.all([
    db.from("posts").select("*").order("published_at", { ascending: false }),
    db.from("lessons").select("*"),
    db.from("lesson_progress").select("user_id, lesson_key, post_message_id"),
    db.from("completed_materials").select("user_id, post_id"),
  ]);

  // База не ответила: это сбой, а не пустая библиотека
  if (postsRes.error || lessonsRes.error) throw new Error((postsRes.error || lessonsRes.error)!.message);
  const posts = postsRes.data;
  const lessonRows = (lessonsRes.data || []) as LessonRow[];
  const byPost = new Map<number, LessonRow[]>();
  for (const r of lessonRows) {
    const list = byPost.get(r.post_message_id) || [];
    list.push(r);
    byPost.set(r.post_message_id, list);
  }

  // Перенесённый урок может быть из любого курса, даже скрытого, поэтому сначала раскладываем все
  const laid = new Map(((posts || []) as PostRow[]).map((p) => [p.id, layOut(p, byPost.get(p.message_id) || [])]));
  const guests = new Map<number, Lesson[]>(), homeOf = new Map<string, number>();
  for (const { away } of laid.values()) for (const { to, lessons } of away) {
    guests.set(to, [...(guests.get(to) || []), ...lessons]);
    for (const l of lessons) homeOf.set(l.key, to);
  }

  const learnersByMsg = new Map<number, Set<number>>();
  for (const r of (progressRes.error ? [] : progressRes.data || []) as { user_id: number; lesson_key: string; post_message_id: number }[]) {
    const at = homeOf.get(r.lesson_key) ?? r.post_message_id, set = learnersByMsg.get(at) || new Set();
    set.add(r.user_id);
    learnersByMsg.set(at, set);
  }
  const readersByPost = new Map<number, Set<number>>();
  for (const r of (completedRes.data || []) as { user_id: number; post_id: number }[]) {
    const set = readersByPost.get(Number(r.post_id)) || new Set();
    set.add(r.user_id);
    readersByPost.set(Number(r.post_id), set);
  }

  return ((posts || []) as PostRow[])
    .filter((p) => !isService(p))
    .map((p) => {
      const learners = new Set([
        ...(learnersByMsg.get(p.message_id) || []),
        ...(readersByPost.get(p.id) || []),
      ]).size;
      return buildItem(p, byPost.get(p.message_id) || [], learners, guests.get(p.message_id), laid.get(p.id));
    });
}
