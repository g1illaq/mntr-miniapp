import { getServiceClient } from "./supabase";
import { countParts, partName, partSize, splitSize, SINGLE_BYTES } from "./parts";
import { allowApp, bigKey, extOf, finishBig, isS3, openBig, putBytes, putPart, s3Size } from "./media-s3";
import { readTask, writeTask, taskIds } from "./homework-store";
import { isPlayable, type LessonRow } from "./library";

/*
  Переезд файлов уроков в Timeweb. from: прежний путь в Supabase или «tg/<id урока>» для файлов из Telegram.
  Новый адрес выводится из прежнего, поэтому прерванный переезд продолжается с того же места. Старые файлы не удаляем.
*/
export type Move = { from: string; parts: number; size: number };
type Row = LessonRow & { mime_type?: string | null; file_name?: string | null };
const db = () => getServiceClient();

async function rows(): Promise<Row[]> {
  const { data, error } = await db().from("lessons").select("*").not("hidden", "is", true).order("id");
  if (error) throw error;
  return data as Row[];
}
async function tasks() {
  return Promise.all((await taskIds()).map(async (id) => ({ id, task: await readTask(id) })));
}

export async function leftToMove(origin: string): Promise<Move[]> {
  await allowApp(origin);
  const left = new Map<string, Move>();
  const add = (from: string, size: number) => { if (!left.has(from)) left.set(from, { from, size, parts: splitSize(from) ? countParts(size) : 1 }); };
  for (const r of await rows()) {
    if (isS3(r.storage_path) || r.video_url) continue;
    if (r.storage_path) add(r.storage_path, r.file_size || 0);
    else if (isPlayable(r)) add("tg/" + r.id, r.file_size || 0);
  }
  for (const { task } of await tasks()) for (const f of task.files) if (!isS3(f.path)) add(f.path, f.size);
  return [...left.values()];
}

const TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg" };

// Куда ляжет файл. Расширение и тип берём из урока или из имени вложения
async function target(from: string) {
  const all = await rows(), tg = /^tg\/(\d+)$/.exec(from)?.[1];
  const row = all.find((r) => (tg ? r.id === Number(tg) : r.storage_path === from));
  const name = row?.file_name || "", known = Object.entries(TYPES).find(([, t]) => t === row?.mime_type)?.[0];
  const ext = known || (extOf(from) !== "bin" && !splitSize(from) ? extOf(from) : extOf(name) !== "bin" ? extOf(name) : splitSize(from) ? "pdf" : row?.kind === "video" ? "mp4" : "bin");
  const type = row?.mime_type || TYPES[ext] || "application/octet-stream";
  const [, hash, size] = /^parts-v1\/([a-f0-9]{64})-(\d+)$/.exec(from) || [];
  const to = hash ? bigKey(hash, Number(size), "x." + ext) : tg ? `tw/tg-${tg}.${ext}` : `tw/${from.replace(/\.\w+$/, "").toLowerCase()}.${ext}`;
  if (!isS3(to) || (tg && !row)) throw new Error("Нельзя перенести " + from);
  return { to, type, row, size: Number(size) || 0 };
}

async function download(path: string) {
  const { data, error } = await db().storage.from("lessons").download(path);
  if (error) throw error;
  return new Uint8Array(await data.arrayBuffer());
}
async function fromTelegram(fileId: string) {
  const token = process.env.BOT_TOKEN!;
  const file = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`).then((r) => r.json());
  if (!file.ok) throw new Error("Telegram не отдал файл");
  const r = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`);
  if (!r.ok) throw new Error("Telegram не отдал файл");
  return new Uint8Array(await r.arrayBuffer());
}

export async function copyPart(from: string, index: number, session: string) {
  const { to, type, row, size } = await target(from);
  if (size) {
    const open = await openBig(to, size, type, session);
    if (!open.done.includes(index) && index < countParts(size)) {
      const bytes = await download(`${from}/${partName(index)}`);
      if (bytes.length !== partSize(size, index)) throw new Error("Часть файла неполная");
      await putPart(to, open.session, index, bytes);
    }
    if (index === countParts(size) - 1 && !(await finishBig(to, size, open.session))) throw new Error("Файл собрался не полностью");
    return { session: open.session };
  }
  const bytes = from.startsWith("tg/") ? await fromTelegram(row!.file_id!) : await download(from);
  if (!bytes.length || bytes.length > SINGLE_BYTES) throw new Error("Неверный размер");
  await putBytes(to, bytes, type);
  if ((await s3Size(to)) !== bytes.length) throw new Error("Файл дошёл не полностью");
  return { session: "" };
}

// Меняем адрес, только когда новый файл на месте и того же размера
export async function relink(from: string) {
  const { to, row, size } = await target(from);
  const bytes = await s3Size(to), was = size || row?.file_size || 0;
  if (!bytes || (was && !from.startsWith("tg/") && bytes !== was)) return false;
  const query = db().from("lessons").update({ storage_path: to, ...(from.startsWith("tg/") ? { file_size: bytes } : {}) });
  const { error } = await (from.startsWith("tg/") ? query.eq("id", row!.id) : query.eq("storage_path", from));
  if (error) throw error;
  for (const { id, task } of await tasks())
    if (task.files.some((f) => f.path === from)) await writeTask(id, { ...task, files: task.files.map((f) => (f.path === from ? { ...f, path: to } : f)) });
  return true;
}
