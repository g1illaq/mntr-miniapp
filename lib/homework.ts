import { PDF_BYTES, SINGLE_BYTES } from "./parts";
export const MAX_FILES = 20;
export const formats = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp,.zip,.odt,.ods,.odp,.mp4,.mov,.mp3,.m4a,.ogg";
export type Resource = { name: string; size: number; path: string };
// order: порядок листов в уроке. «l12» это файл из программы с таким id, «f0» вложение по номеру в files.
// Есть order, значит задание собрали в новом редакторе и текст в нём полный
export type Task = { text: string; files: Resource[]; order?: string[] };
export type TaskSize = { files: number; text: boolean };
export type VisibleTask = { text: string; order?: string[]; files: { name: string; size: number; url: string; path?: string }[] };
export function validFile({ name, size }: { name: string; size: number }) {
  if (typeof name !== "string" || name.length > 200 || /[\\/\u0000-\u001f]/.test(name)) return false;
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
  return (
    formats.split(",").includes(ext) &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= (ext === ".pdf" ? PDF_BYTES : SINGLE_BYTES)
  );
}
export function displaySize(n: number) {
  return n < 1048576 ? Math.ceil(n / 1024) + " КБ" : (n / 1048576).toFixed(1).replace(".", ",") + " МБ";
}

export const fileKind = (name: string) =>
  /\.(jpe?g|png|webp)$/i.test(name) ? "image" : /\.(mp4|mov)$/i.test(name) ? "video" : /\.(mp3|m4a|ogg)$/i.test(name) ? "audio" : "file";

// Листы из программы и вложения одним списком. Чего нет в order, остаётся в конце в прежнем порядке
export function inTaskOrder<T extends { id: string }>(list: T[], order: string[] = []): T[] {
  const place = new Map(order.map((id, i) => [id, i]));
  return list.map((x, i) => ({ x, at: place.get(x.id) ?? order.length + i })).sort((a, b) => a.at - b.at).map(({ x }) => x);
}
