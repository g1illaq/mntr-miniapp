// Просмотренные отрезки видео и тайм-коды из описания. Общее для сервера и экранов
export type Range = [number, number];
const GAP = 1.5; // мелкие разрывы между отрезками не считаем пропуском
export const WATCH_ENOUGH = 0.95;

export function joinRanges(...lists: (Range[] | null | undefined)[]): Range[] {
  const all = lists.flatMap((l) => l || []).filter((r) => r[1] > r[0]).sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const [a, b] of all) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + GAP) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
export const covered = (r: Range[] | null | undefined) => (r || []).reduce((s, [a, b]) => s + b - a, 0);
// Часть отрезков между двумя секундами: по ней видно, сколько посмотрели одного видео из нескольких
export const clipRanges = (r: Range[] | null | undefined, from: number, to: number) => (r || []).map(([a, b]): Range => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);
// Первое место, которое ещё не смотрели
export const firstGap = (r: Range[]) => (r.length && r[0][0] <= GAP ? r[0][1] : 0);

// То, что прислал браузер, приводим к отрезкам или отбрасываем
export function cleanRanges(v: unknown): Range[] {
  if (!Array.isArray(v)) return [];
  const ok = v.slice(0, 500).filter((r): r is Range => Array.isArray(r) && r.length === 2 && r.every((n) => typeof n === "number" && n >= 0 && n < 86400));
  return joinRanges(ok.map(([a, b]): Range => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]));
}

export interface Chapter { at: number; label: string; title: string }
const CODE = /^[^\p{L}\d]*((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[—–\-:.)|]*\s*(.+)$/u;
// Строки «02:05 — История денег» становятся тайм-кодами, остальное остаётся текстом
export function splitChapters(description: string | null): { text: string; chapters: Chapter[] } {
  const rest: string[] = [], chapters: Chapter[] = [];
  for (const line of (description || "").split("\n")) {
    const c = CODE.exec(line.trim());
    if (c) chapters.push({ at: c[1].split(":").reduce((s, x) => s * 60 + Number(x), 0), label: c[1], title: c[2] });
    else if (!/^[^\p{L}]*тайм-?\s?коды?[^\p{L}]*$/iu.test(line)) rest.push(line);
  }
  return { text: rest.join("\n").trim(), chapters: chapters.sort((a, b) => a.at - b.at) };
}

// Встроенный плеер открываем сразу на нужной секунде
export function embedAt(src: string, sec: number): string {
  const u = new URL(src), s = Math.floor(sec);
  if (u.hostname.endsWith("youtube.com")) { u.searchParams.set("start", String(s)); u.searchParams.set("autoplay", "1"); }
  else if (u.hostname === "vk.com") { u.searchParams.set("t", `${Math.floor(s / 60)}m${s % 60}s`); u.searchParams.set("autoplay", "1"); }
  else u.searchParams.set("t", String(s));
  return u.href;
}
