import { PDF_BYTES, SINGLE_BYTES } from "./parts";
export const MAX_FILES = 10;
export const formats = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp,.zip,.odt,.ods,.odp";
export type Resource = { name: string; size: number; path: string };
export type Task = { text: string; files: Resource[] };
export type VisibleTask = { text: string; files: { name: string; size: number; url: string; path?: string }[] };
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
