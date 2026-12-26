// Fixed layout for v1. Changing the chunk size would invalidate existing seek offsets.
export const PART_BYTES = 32 * 1024 * 1024;
export const SINGLE_BYTES = 50 * 1024 * 1024;
export const MAX_BYTES = 64 * 1024 ** 3;
export const PDF_BYTES = 512 * 1024 ** 2;
export function canSplit(type: string, size: number) {
  return type === "application/pdf" ? size <= PDF_BYTES : /^video\/[a-z0-9.+-]+$/i.test(type) && size <= MAX_BYTES;
}
export const partName = (n: number) => String(n).padStart(5, "0") + ".bin";
export const countParts = (size: number) => Math.ceil(size / PART_BYTES);
export const partSize = (size: number, n: number) => Math.min(PART_BYTES, size - n * PART_BYTES);
export function partsRoot(hash: string, size: number) {
  return /^[a-f0-9]{64}$/.test(hash) && Number.isSafeInteger(size) && size > SINGLE_BYTES && size <= MAX_BYTES
    ? `parts-v1/${hash}-${size}`
    : null;
}
export function splitSize(root: string) {
  const match = /^parts-v1\/([a-f0-9]{64})-(\d+)$/.exec(root);
  return match && partsRoot(match[1], Number(match[2])) === root ? Number(match[2]) : 0;
}
export function requestedBytes(header: string | null, size: number) {
  if (!header) return { start: 0, end: size - 1 };
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end && Number.isSafeInteger(start) ? { start, end } : null;
}
