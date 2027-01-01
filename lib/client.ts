"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LessonState, ProgressState } from "@/lib/types";
import { joinRanges } from "@/lib/watch";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function tgApp(): any {
  return typeof window !== "undefined" ? (window as any).Telegram?.WebApp : null;
}

export function initData(): string {
  return tgApp()?.initData || "";
}

export function haptic(kind: "light" | "success" | "select" = "light") {
  const h = tgApp()?.HapticFeedback;
  if (!h) return;
  try {
    if (kind === "success") h.notificationOccurred("success");
    else if (kind === "select") h.selectionChanged();
    else h.impactOccurred("light");
  } catch {}
}

export function openLink(url: string) {
  const tg = tgApp();
  try {
    if (/^https:\/\/t\.me\//.test(url) && tg?.openTelegramLink) return tg.openTelegramLink(url);
    if (tg?.openLink) return tg.openLink(url);
  } catch {}
  window.open(url, "_blank");
}

// Связь моргнула или сервер на секунду не ответил: чтение и отметки уроков повторяем сами, до трёх раз.
// Остальные записи не повторяем: первая могла дойти, и получилось бы две
const WAIT = 25_000, PAUSES = [700, 2000];
export async function api(path: string, init?: RequestInit): Promise<Response> {
  const go = (signal?: AbortSignal | null) => fetch(path, {
    ...init, signal,
    headers: { "Content-Type": "application/json", "x-telegram-init-data": initData(), ...(init?.headers || {}) },
  });
  const safe = (init?.method || "GET") === "GET" || path === "/api/me";
  if (!safe) return go(init?.signal);
  for (let n = 0; ; n++) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), WAIT), cancel = () => stop.abort();
    if (init?.signal?.aborted) cancel();
    init?.signal?.addEventListener("abort", cancel);
    try {
      const r = await go(stop.signal);
      if (r.status < 500 || n >= PAUSES.length) return r;
    } catch (e) {
      if (n >= PAUSES.length || init?.signal?.aborted) throw e;
    } finally { clearTimeout(timer); }
    await new Promise((done) => setTimeout(done, PAUSES[n]));
  }
}

function storageGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function storageSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
export { storageGet, storageSet };

const empty: ProgressState = { lessons: {}, posts: {}, saved: [] };

function merge(local: ProgressState, server: Pick<ProgressState, "lessons" | "posts">): ProgressState {
  const lessons = { ...local.lessons };
  for (const [k, s] of Object.entries(server.lessons)) {
    const l = lessons[k];
    if (!l || (s.status === "completed" && l.status !== "completed") || (!l.note && s.note)) lessons[k] = { ...l, ...s, note: s.note ?? l?.note ?? null };
    // Смотрели на двух устройствах: складываем просмотренное
    if (l && s.watched?.length) lessons[k] = { ...lessons[k], watched: joinRanges(l.watched, s.watched) };
  }
  return { lessons, posts: { ...server.posts, ...local.posts }, saved: local.saved };
}

export function useProgress(userId: number | null) {
  const key = `mntr_progress_v2_${userId ?? "guest"}`;
  const [progress, setProgress] = useState<ProgressState>(empty);
  const [ready, setReady] = useState(false);
  const online = useRef(false);

  useEffect(() => {
    const local = storageGet<ProgressState>(key, empty);
    // Перенос старого избранного из первой версии приложения
    if (!local.saved?.length) local.saved = storageGet<string[]>(`mntr_saved_${userId ?? "guest"}`, []);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProgress({ ...empty, ...local });
    setReady(true);

    if (!initData()) return;
    api("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((server) => {
        if (!server) return;
        online.current = true;
        setProgress((cur) => {
          const next = merge(cur, server);
          storageSet(key, next);
          // Локальные отметки, которых нет на сервере (например, сделанные офлайн), досылаем
          for (const [k, s] of Object.entries(next.lessons)) {
            if (!server.lessons[k]) api("/api/me", { method: "POST", body: JSON.stringify({ type: "lesson", key: k, postMessageId: Number(k.split(":")[0]), state: s }) });
          }
          return next;
        });
      })
      .catch(() => {});
  }, [key, userId]);

  const commit = useCallback(
    (fn: (p: ProgressState) => ProgressState) =>
      setProgress((cur) => {
        const next = fn(cur);
        storageSet(key, next);
        return next;
      }),
    [key]
  );

  const setLesson = useCallback(
    (lessonKey: string, patch: Partial<LessonState> | null) => {
      commit((cur) => {
        const lessons = { ...cur.lessons };
        let state: LessonState | null = null;
        if (patch === null) delete lessons[lessonKey];
        else {
          const fresh: LessonState = { status: "started", startedAt: new Date().toISOString(), completedAt: null, positionSec: 0, note: null };
          state = { ...fresh, ...lessons[lessonKey], ...patch };
          lessons[lessonKey] = state;
        }
        if (initData()) {
          api("/api/me", {
            method: "POST",
            body: JSON.stringify({ type: "lesson", key: lessonKey, postMessageId: Number(lessonKey.split(":")[0]), state }),
          }).catch(() => {});
        }
        return { ...cur, lessons };
      });
    },
    [commit]
  );

  const setPostDone = useCallback(
    (postId: number, done: boolean) => {
      commit((cur) => {
        const posts = { ...cur.posts };
        if (done) posts[String(postId)] = new Date().toISOString();
        else delete posts[String(postId)];
        if (initData()) api("/api/me", { method: "POST", body: JSON.stringify({ type: "post", postId, done }) }).catch(() => {});
        return { ...cur, posts };
      });
    },
    [commit]
  );

  const toggleSaved = useCallback(
    (id: string) =>
      commit((cur) => ({
        ...cur,
        saved: cur.saved.includes(id) ? cur.saved.filter((x) => x !== id) : [id, ...cur.saved],
      })),
    [commit]
  );

  return { progress, ready, setLesson, setPostDone, toggleSaved };
}
