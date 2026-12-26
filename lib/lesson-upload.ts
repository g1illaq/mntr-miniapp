import { api } from "./client";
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

function put(url: string, body: Blob, signal: AbortSignal, progress: (bytes: number) => void) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const x = new XMLHttpRequest();
    const cancel = () => x.abort();
    x.open("PUT", url);
    x.timeout = 900000;
    x.setRequestHeader("Content-Type", body.type || "application/octet-stream");
    x.upload.onprogress = (e) => progress(e.loaded);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("storage")));
    x.onerror = x.ontimeout = () => reject(new Error("Связь прервалась. Попробуйте продолжить загрузку."));
    x.onabort = () => reject(new DOMException("Пауза", "AbortError"));
    x.onloadend = () => signal.removeEventListener("abort", cancel);
    signal.addEventListener("abort", cancel, { once: true });
    x.send(body);
  });
}

export const uploadType = (file: File) =>
  (!file.type || file.type === "application/octet-stream") && /\.pdf$/i.test(file.name) ? "application/pdf" : file.type;

export function fitsUpload(file: File) {
  return file.size > 0 && (file.size <= SINGLE_BYTES || canSplit(uploadType(file), file.size));
}

// Read one part at a time. A reselected file must match every part, not just its name and size.
export async function uploadLesson(file: File, signal: AbortSignal, report: (label: string, percent: number) => void) {
  const size = file.size;
  if (!fitsUpload(file)) throw new Error("size");
  const progress = (bytes: number) => report("Загрузка", Math.min(99, Math.floor((100 * bytes) / size)));
  if (size <= SINGLE_BYTES) {
    const { path, url } = await adminCall<{ path: string; url: string }>(
      "lesson.upload",
      { size, name: file.name },
      signal,
    );
    await put(url, file, signal, progress);
    return path;
  }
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
  const inspect = () => adminCall<{ path: string; done: number[] }>("lesson.parts", { size, hash }, signal);
  const { path, done } = await inspect();
  const complete = new Set(done);
  let uploaded = done.reduce((sum, i) => sum + partSize(size, i), 0);
  progress(uploaded);
  for (let index = 0; index < total; index++) {
    if (complete.has(index)) continue;
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        const { url } = await adminCall<{ url: string }>("lesson.parts", { size, hash, index }, signal);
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
  return path;
}
