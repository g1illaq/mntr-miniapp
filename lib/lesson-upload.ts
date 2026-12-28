import type { Lesson } from "@/lib/types";
import { api, storageGet, storageSet } from "./client";
import { canSplit, countParts, PART_BYTES, partSize, SINGLE_BYTES } from "./parts";

export async function adminCall<T = unknown>(
  action: string,
  data: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const r = await api("/api/community/admin", { method: "POST", body: JSON.stringify({ action, ...data }), signal });
  const result = await r.json();
  if (!r.ok) throw new Error(result.error);
  return result;
}

// Повтор безопасен только там, где второй такой же запрос ничего не испортит
export async function adminRetry<T = unknown>(action: string, data: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await adminCall<T>(action, data, signal);
    } catch (e) {
      // TypeError: запрос не дошёл или ответ потерялся. Отказ сервера повторять незачем
      if (signal?.aborted || !(e instanceof TypeError) || attempt === 3) throw e;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
}

// Урок прячется, а не стирается. У урока из программы ещё нет записи: создаём её сразу скрытой, чтобы место осталось за ним
export const hideLesson = (l: Lesson) =>
  l.lessonId
    ? adminCall("lesson.update", { id: l.lessonId, hidden: true })
    : adminCall("lesson.plan", { post: l.postMessageId, position: Number(l.key.split(":")[1]), title: l.title, hidden: true });

// Идёт ли загрузка: приложение спрашивает перед уходом со страницы
let active = false;
export const setUploading = (on: boolean) => { active = on; };
export const mayLeave = () => !active || confirm("Идёт загрузка. Если уйти, урок не сохранится. Всё равно выйти?");

// Файл, который уже ушёл в хранилище, но ещё не сохранён в уроке. После обрыва второй раз его не загружаем
const SENT = "mntr_sent_files", SENT_MS = 86400000;
type Sent = Record<string, { path: string; at: number }>;
const sentFiles = () => Object.fromEntries(Object.entries(storageGet<Sent>(SENT, {})).filter(([, x]) => Date.now() - x.at < SENT_MS));
const sentKey = (f: File) => [f.name, f.size, f.lastModified].join("|");
export const forgetFiles = (paths: (string | undefined)[]) =>
  storageSet(SENT, Object.fromEntries(Object.entries(sentFiles()).filter(([, x]) => !paths.includes(x.path))));

const QUIET_MS = 120000; // столько ждём без единого байта или ответа, потом считаем связь потерянной
function put(url: string, body: Blob, signal: AbortSignal, progress: (bytes: number) => void) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const x = new XMLHttpRequest();
    const cancel = () => x.abort();
    const lost = () => reject(new Error("lost"));
    let quiet: ReturnType<typeof setTimeout>;
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => { lost(); x.abort(); }, QUIET_MS); };
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", body.type || "application/octet-stream");
    x.upload.onprogress = (e) => { alive(); progress(e.loaded); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("storage")));
    x.onerror = lost;
    x.onabort = () => reject(new DOMException("Пауза", "AbortError"));
    x.onloadend = () => { clearTimeout(quiet); signal.removeEventListener("abort", cancel); };
    signal.addEventListener("abort", cancel, { once: true });
    alive();
    x.send(body);
  });
}

async function uploadWhole(file: File, signal: AbortSignal, progress: (bytes: number) => void) {
  const { size, name } = file, key = sentKey(file);
  const arrived = async (path: string) => (await adminRetry<{ ok: boolean }>("lesson.arrived", { path, size }, signal)).ok;
  const before = sentFiles()[key]?.path;
  if (before && (await arrived(before))) return before;
  for (let attempt = 0; ; attempt++) {
    const { path, url } = await adminRetry<{ path: string; url: string }>("lesson.upload", { size, name }, signal);
    storageSet(SENT, { ...sentFiles(), [key]: { path, at: Date.now() } });
    try {
      await put(url, file, signal, progress);
      return path;
    } catch (e) {
      signal.throwIfAborted();
      // Файл мог дойти целиком, а потерялся только ответ
      if (await arrived(path)) return path;
      if (attempt === 2) throw e;
    }
  }
}

export const uploadType = (file: File) =>
  (!file.type || file.type === "application/octet-stream") && /\.pdf$/i.test(file.name) ? "application/pdf" : file.type;

export function fitsUpload(file: File) {
  return file.size > 0 && (file.size <= SINGLE_BYTES || canSplit(uploadType(file), file.size));
}

const BIG = "mntr_big_uploads";
// Read one part at a time. A reselected file must match every part, not just its name and size.
export async function uploadLesson(file: File, signal: AbortSignal, report: (label: string, percent: number) => void) {
  const size = file.size;
  if (!fitsUpload(file)) throw new Error("size");
  const progress = (bytes: number) => report("Загрузка", Math.min(99, Math.floor((100 * bytes) / size)));
  if (size <= SINGLE_BYTES) return uploadWhole(file, signal, progress);
  const total = countParts(size);
  const part = (i: number) => file.slice(i * PART_BYTES, (i + 1) * PART_BYTES);
  const sums = new Uint8Array(total * 32);
  for (let i = 0; i < total; i++) {
    signal.throwIfAborted();
    report("Проверка файла", Math.floor((100 * i) / total));
    const sum = await crypto.subtle.digest("SHA-256", await part(i).arrayBuffer());
    sums.set(new Uint8Array(sum), i * 32);
  }
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", sums)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  // session: незаконченная загрузка в Timeweb. Помним её, чтобы продолжить после закрытия страницы
  const about = { size, hash, name: file.name, type: uploadType(file) }, key = hash + "-" + size;
  const sessions = () => storageGet<Record<string, string>>(BIG, {});
  const inspect = () => adminRetry<{ path: string; done: number[]; session?: string }>("lesson.parts", { ...about, session: sessions()[key] }, signal);
  const { path, done, session } = await inspect();
  if (session) storageSet(BIG, { ...sessions(), [key]: session });
  const complete = new Set(done);
  let uploaded = done.reduce((sum, i) => sum + partSize(size, i), 0);
  progress(uploaded);
  for (let index = 0; index < total; index++) {
    if (complete.has(index)) continue;
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        const { url } = await adminRetry<{ url: string }>("lesson.parts", { ...about, session, index }, signal);
        await put(url, part(index), signal, (sent) => progress(uploaded + sent));
        break;
      } catch (e) {
        signal.throwIfAborted();
        if (attempt === 2) throw e;
        await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
        // A successful PUT can lose its response. Never overwrite an existing chunk.
        if ((await inspect()).done.includes(index)) break;
      }
    }
    uploaded += partSize(size, index);
    progress(uploaded);
  }
  if (session !== undefined) {
    await adminRetry("lesson.finish", { path, size, session }, signal);
    storageSet(BIG, Object.fromEntries(Object.entries(sessions()).filter(([k]) => k !== key)));
  }
  return path;
}
