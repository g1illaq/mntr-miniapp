import { getServiceClient } from "@/lib/supabase";
import type { ItemKind, Lesson, LibraryItem } from "@/lib/types";
import { stripEmoji } from "@/lib/text";
export { stripEmoji };

export const CHANNEL_ID = -1003555330551;
export const DISCUSSION_GROUP_ID = -1003797823590;
const CHANNEL_LINK_ID = "3555330551";
// Bot API отдает файлы только до 20 МБ — больше смотрим в Telegram
const MAX_INAPP_BYTES = 20 * 1024 * 1024;

interface PostRow {
  id: number;
  message_id: number;
  caption: string | null;
  body: string | null;
  photo_url: string | null;
  hashtags: string[] | null;
  published_at: string;
  hidden?: boolean | null;
}

interface LessonRow {
  id: number;
  post_message_id: number;
  source_chat_id: number;
  source_msg_id: number;
  kind: string;
  title: string | null;
  description: string | null;
  file_id: string | null;
  file_size: number | null;
  duration: number | null;
  thumb_url: string | null;
  position: number | null;
  hidden: boolean | null;
}

const isHashtagLine = (l: string) => /^(#[\wа-яА-ЯёЁ]+\s*)+$/.test(l.trim());
const isLessonsHint = (l: string) => /(под\s+постом|в\s+комментари[а-я]*\s*$)/i.test(stripEmoji(l));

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
  return [main, body?.trim()].filter(Boolean).join("\n\n");
}

const postLink = (messageId: number) =>
  messageId > 0 && messageId < 1_000_000 ? `https://t.me/c/${CHANNEL_LINK_ID}/${messageId}` : null;

function lessonLink(postMsg: number, row?: LessonRow): string | null {
  const base = postLink(postMsg);
  if (!base) return null;
  if (!row) return `${base}?thread=${postMsg}`;
  if (row.source_chat_id === DISCUSSION_GROUP_ID) return `${base}?comment=${row.source_msg_id}`;
  return postLink(row.source_msg_id);
}

function kindOf(tags: string[], lessons: Lesson[], rows: LessonRow[], caption: string): ItemKind {
  if (tags.some((t) => ["промокоды", "партнеры", "партнёры"].includes(t))) return "promo";
  if (rows.length === 1 && rows[0].source_chat_id === CHANNEL_ID && rows[0].kind === "video") return "video";
  if (lessons.length > 0 || isLessonsHint(caption)) {
    // «Курс», «уроки», «модули» — курс; «будем собирать…», книги, ссылки — подборка
    return /курс|урок|модул/i.test(caption.split("\n").slice(0, 8).join(" ")) ? "course" : "collection";
  }
  return "article";
}

export function buildItem(post: PostRow, rows: LessonRow[], learners: number): LibraryItem {
  const caption = post.caption || "";
  const title = titleOf(caption);
  const tags = (post.hashtags || []).map((h) => h.replace(/^#/, "").toLowerCase());

  const sorted = rows
    .filter((r) => !r.hidden)
    .sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.source_msg_id - b.source_msg_id);

  const planned = plannedLessons(caption);
  let lessons: Lesson[];
  if (sorted.length > 0) {
    // Если видео ровно столько, сколько уроков в плане поста, берем из плана разделы и названия
    const plan = planned.length === sorted.length ? planned : null;
    lessons = sorted.map((r, i) => ({
      key: `${post.message_id}:${i + 1}`,
      postMessageId: post.message_id,
      position: i + 1,
      title: (r.title?.trim() && r.title !== "Урок" ? r.title.trim() : plan?.[i].title) || `Урок ${i + 1}`,
      module: plan?.[i].module ?? null,
      description: r.description,
      duration: r.duration,
      thumb: r.thumb_url || post.photo_url,
      kind: r.kind === "document" ? "document" : "video",
      lessonId: r.id,
      playable: r.kind === "video" && !!r.file_id && (r.file_size ?? 0) <= MAX_INAPP_BYTES,
      tgLink: lessonLink(post.message_id, r),
    }));
  } else {
    lessons = planned.map((t, i) => ({
      key: `${post.message_id}:${i + 1}`,
      postMessageId: post.message_id,
      position: i + 1,
      title: t.title,
      module: t.module,
      description: null,
      duration: null,
      thumb: post.photo_url,
      kind: "stub",
      lessonId: null,
      playable: false,
      tgLink: lessonLink(post.message_id),
    }));
  }

  return {
    id: post.id,
    messageId: post.message_id,
    kind: kindOf(tags, lessons, sorted, caption),
    title,
    subtitle: subtitleOf(caption, title),
    body: cleanBody(caption, post.body),
    cover: post.photo_url,
    tags,
    publishedAt: post.published_at,
    tgLink: postLink(post.message_id),
    lessons,
    learners,
    totalDuration: lessons.reduce((s, l) => s + (l.duration || 0), 0),
  };
}

// Служебные посты (закреп с кнопкой приложения и т.п.) в библиотеку не попадают
function isService(p: PostRow): boolean {
  const c = p.caption || "";
  return !!p.hidden || c.trim().length < 12 || /mntrcomm_bot\/mntr|мини-?прил/i.test(c);
}

export async function loadLibrary(): Promise<LibraryItem[]> {
  const db = getServiceClient();
  const [{ data: posts }, lessonsRes, progressRes, completedRes] = await Promise.all([
    db.from("posts").select("*").order("published_at", { ascending: false }),
    db.from("lessons").select("*"),
    db.from("lesson_progress").select("user_id, post_message_id"),
    db.from("completed_materials").select("user_id, post_id"),
  ]);

  // Таблиц v2 может еще не быть — тогда просто работаем без уроков
  const lessonRows = (lessonsRes.error ? [] : lessonsRes.data || []) as LessonRow[];
  const byPost = new Map<number, LessonRow[]>();
  for (const r of lessonRows) {
    const list = byPost.get(r.post_message_id) || [];
    list.push(r);
    byPost.set(r.post_message_id, list);
  }

  const learnersByMsg = new Map<number, Set<number>>();
  for (const r of (progressRes.error ? [] : progressRes.data || []) as { user_id: number; post_message_id: number }[]) {
    const set = learnersByMsg.get(r.post_message_id) || new Set();
    set.add(r.user_id);
    learnersByMsg.set(r.post_message_id, set);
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
      return buildItem(p, byPost.get(p.message_id) || [], learners);
    });
}
