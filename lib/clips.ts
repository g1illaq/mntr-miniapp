import type { Range } from "@/lib/watch";

// Урок из нескольких видео. Просмотр считаем по одной общей дорожке: второе видео начинается там, где кончилось первое
export type Clip = { name: string; size: number; duration: number };
export type StoredClip = Clip & { path: string };
export const MAX_CLIPS = 9; // вместе с первым 10 видео в уроке

export const clipSum = (clips?: Clip[] | null) => (clips || []).reduce((s, c) => s + c.duration, 0);
// Отрезки дорожки по порядку: [начало, конец] каждого видео
export function clipTrack(total: number | null, clips?: Clip[] | null): Range[] {
  let at = Math.max(0, (total || 0) - clipSum(clips));
  return [[0, at], ...(clips || []).map((c): Range => [at, (at += c.duration)])];
}
export const clipAt = (track: Range[], sec: number) => Math.max(0, track.findLastIndex(([from]) => sec >= from));
