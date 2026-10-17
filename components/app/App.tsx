"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lesson, LibraryItem, LessonState } from "@/lib/types";
import { useProgress, tgApp, initData, haptic, openLink, storageGet, storageSet } from "@/lib/client";
import { achievements, activities, bestStreak, levelOf, streak, totalXp, weekCount, WEEK_GOAL, XP } from "@/lib/gamification";
import { Ctx, type AppCtx, type LibraryFilter, type Route, type Tab, type ThemeMode } from "./ctx";
import { TabBar } from "./TabBar";
import { Today } from "./Today";
import { Library } from "./Library";
import { PathScreen } from "./Path";
import { Profile } from "./Profile";
import { ItemView } from "./ItemView";
import { LessonView } from "./LessonView";
import { NotesView } from "./NotesView";
import { Gate } from "./Gate";
import { WeekRing } from "./Ring";

interface Toast { title: string; sub?: string; ring?: number }
interface PendingWatch { itemId: number; key: string; title: string; at: number }

export default function App() {
  const [user, setUser] = useState<AppCtx["user"]>({ id: null, firstName: "", photo: null });
  const [access, setAccess] = useState<"loading" | "ok" | "denied" | "outside">("loading");
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>("today");
  const [stack, setStack] = useState<Route[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pending, setPending] = useState<PendingWatch | null>(null);
  const [askWatched, setAskWatched] = useState<PendingWatch | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>("auto");
  const [lastVisit, setLastVisit] = useState<number>(0);
  const [libraryFilter, setLibraryFilterState] = useState<LibraryFilter>({ kind: "all", status: "all", query: "" });

  const { progress, setLesson, setPostDone, toggleSaved: toggleSavedRaw } = useProgress(user.id);

  /* ── Telegram, тема, доступ ─────────────────────────────────────── */
  useEffect(() => {
    const tg = tgApp();
    try { tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.(); } catch {}
    // Настройки из хранилища браузера читаем после монтирования, чтобы не ломать гидрацию
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(storageGet<ThemeMode>("mntr_theme", "auto"));
    const prev = storageGet<number>("mntr_last_visit", 0);
    setLastVisit(prev || Date.now() - 7 * 86400000);
    storageSet("mntr_last_visit", Date.now());

    const data = initData();
    if (!data) {
      // Вне Telegram: в разработке открываем как гостя, в проде просим открыть в Telegram
      if (process.env.NODE_ENV === "development") {
        setUser({ id: null, firstName: "Гость", photo: null });
        setAccess("ok");
      } else setAccess("outside");
      return;
    }
    const u = tg?.initDataUnsafe?.user;
    if (u) setUser({ id: u.id, firstName: u.first_name || "", photo: u.photo_url || null });
    fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData: data }) })
      .then((r) => r.json())
      .then((d) => setAccess(d.isMember ? "ok" : "denied"))
      .catch(() => setAccess("ok"));
  }, []);

  useEffect(() => {
    const apply = () => {
      const tg = tgApp();
      const resolved = theme === "auto" ? (tg?.colorScheme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) : theme;
      document.documentElement.dataset.theme = resolved;
      const bg = resolved === "light" ? "#f2f3f5" : "#0e0e11";
      try { tg?.setHeaderColor?.(bg); tg?.setBackgroundColor?.(bg); tg?.setBottomBarColor?.(bg); } catch {}
    };
    apply();
    const tg = tgApp();
    tg?.onEvent?.("themeChanged", apply);
    return () => tg?.offEvent?.("themeChanged", apply);
  }, [theme]);

  const loadItems = useCallback(() => {
    setLoading(true);
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => { setItems(d.items || []); setError(d.error || null); })
      .catch(() => setError("Нет соединения. Проверьте интернет и откройте приложение снова."))
      .finally(() => setLoading(false));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (access === "ok") loadItems(); }, [access, loadItems]);

  /* ── Навигация + системная кнопка «Назад» ───────────────────────── */
  const push = useCallback((r: Route) => { haptic("light"); setStack((s) => [...s, r]); window.scrollTo(0, 0); }, []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const setTab = useCallback((t: Tab) => { haptic("select"); setStack([]); setTabState(t); window.scrollTo(0, 0); }, []);

  useEffect(() => {
    const bb = tgApp()?.BackButton;
    if (!bb) return;
    if (stack.length) bb.show(); else bb.hide();
    bb.onClick(pop);
    return () => bb.offClick(pop);
  }, [stack.length, pop]);

  /* ── Геймификация ───────────────────────────────────────────────── */
  const acts = useMemo(() => activities(items, progress), [items, progress]);
  const stats = useMemo(() => {
    const xp = totalXp(items, progress);
    return { streak: streak(acts), best: bestStreak(acts), week: weekCount(acts), xp, level: levelOf(xp), lessonsDone: acts.filter((a) => a.kind === "lesson").length };
  }, [acts, items, progress]);
  const badges = useMemo(() => achievements(items, progress, acts), [items, progress, acts]);

  const newIds = useMemo(
    () => new Set(lastVisit ? items.filter((i) => new Date(i.publishedAt).getTime() > lastVisit).map((i) => i.id) : []),
    [items, lastVisit]
  );

  // Новое достижение — показываем тост один раз
  const unlocked = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!items.length) return;
    const now = new Set(badges.filter((b) => b.value >= b.target).map((b) => b.id));
    if (unlocked.current) {
      const fresh = badges.find((b) => now.has(b.id) && !unlocked.current!.has(b.id));
      if (fresh) setTimeout(() => setToast({ title: `Достижение: ${fresh.title}`, sub: fresh.hint }), 1600);
    }
    unlocked.current = now;
  }, [badges, items.length]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  /* ── Действия ───────────────────────────────────────────────────── */
  const touchLesson = useCallback((lesson: Lesson, patch: Partial<LessonState>) => setLesson(lesson.key, patch), [setLesson]);

  const completeLesson = useCallback((item: LibraryItem, lesson: Lesson) => {
    if (progress.lessons[lesson.key]?.status === "completed") return;
    setLesson(lesson.key, { status: "completed", completedAt: new Date().toISOString() });
    haptic("success");
    const weekAfter = stats.week + 1;
    const courseDone = item.lessons.every((l) => l.key === lesson.key || progress.lessons[l.key]?.status === "completed");
    if (courseDone && item.lessons.length > 1) setToast({ title: "Курс пройден", sub: `+${XP.lesson + XP.course} XP`, ring: weekAfter });
    else if (weekAfter === WEEK_GOAL) setToast({ title: "Кольцо недели замкнуто", sub: `${WEEK_GOAL} из ${WEEK_GOAL} · +${XP.lesson} XP`, ring: weekAfter });
    else setToast({ title: "Урок пройден", sub: `+${XP.lesson} XP · неделя ${Math.min(weekAfter, WEEK_GOAL)} из ${WEEK_GOAL}`, ring: weekAfter });
  }, [progress.lessons, setLesson, stats.week]);

  const resetLesson = useCallback((lesson: Lesson) => setLesson(lesson.key, null), [setLesson]);

  const openLesson = useCallback((item: LibraryItem, lesson: Lesson) => {
    if (!progress.lessons[lesson.key]) setLesson(lesson.key, { status: "started" });
    push({ type: "lesson", id: item.id, key: lesson.key });
  }, [progress.lessons, push, setLesson]);

  const watchInTelegram = useCallback((item: LibraryItem, lesson: Lesson) => {
    if (!lesson.tgLink && !item.tgLink) return;
    if (!progress.lessons[lesson.key]) setLesson(lesson.key, { status: "started" });
    setPending({ itemId: item.id, key: lesson.key, title: lesson.title, at: Date.now() });
    openLink(lesson.tgLink || item.tgLink!);
  }, [progress.lessons, setLesson]);

  // Вернулись из Telegram после просмотра — спрашиваем, досмотрели ли
  useEffect(() => {
    if (!pending) return;
    const back = () => {
      if (document.visibilityState === "hidden") return;
      if (Date.now() - pending.at > 15000 && progress.lessons[pending.key]?.status !== "completed") setAskWatched(pending);
      setPending(null);
    };
    const tg = tgApp();
    tg?.onEvent?.("activated", back);
    document.addEventListener("visibilitychange", back);
    return () => { tg?.offEvent?.("activated", back); document.removeEventListener("visibilitychange", back); };
  }, [pending, progress.lessons]);

  const setArticleDone = useCallback((item: LibraryItem, done: boolean) => {
    setPostDone(item.id, done);
    if (done) {
      haptic("success");
      setToast({ title: "Отмечено как прочитанное", sub: `+${XP.article} XP`, ring: stats.week + 1 });
    }
  }, [setPostDone, stats.week]);

  const toggleSaved = useCallback((id: number) => {
    haptic("light");
    const was = progress.saved.includes(String(id));
    toggleSavedRaw(String(id));
    setToast({ title: was ? "Убрано из избранного" : "Сохранено в избранное" });
  }, [progress.saved, toggleSavedRaw]);

  const setTheme = useCallback((t: ThemeMode) => { setThemeState(t); storageSet("mntr_theme", t); }, []);
  const setLibraryFilter = useCallback((f: Partial<LibraryFilter>) => setLibraryFilterState((cur) => ({ ...cur, ...f })), []);

  const ctx: AppCtx = {
    user, items, loading, error, progress, acts, stats, badges, newIds, tab, setTab, libraryFilter, setLibraryFilter,
    push, pop, depth: stack.length, openLesson, watchInTelegram, completeLesson, resetLesson, touchLesson,
    setArticleDone, toggleSaved, theme, setTheme,
  };

  if (access === "loading") return <div className="app" />;
  if (access !== "ok") return <Gate reason={access} />;

  const top = stack[stack.length - 1];
  const askItem = askWatched && items.find((i) => i.id === askWatched.itemId);
  const askLesson = askItem?.lessons.find((l) => l.key === askWatched?.key);

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <div style={{ display: top ? "none" : "block" }}>
          {tab === "today" && <Today />}
          {tab === "library" && <Library />}
          {tab === "path" && <PathScreen />}
          {tab === "profile" && <Profile />}
        </div>
        {top?.type === "item" && <ItemView key={`i${top.id}`} id={top.id} />}
        {top?.type === "lesson" && <LessonView key={`l${top.key}`} id={top.id} lessonKey={top.key} />}
        {top?.type === "notes" && <NotesView />}
        {!top && <TabBar />}

        {toast && (
          <div className="toast" role="status">
            {toast.ring !== undefined ? <WeekRing count={toast.ring} size={34} /> : <span style={{ width: 8 }} />}
            <div>
              <div>{toast.title}</div>
              {toast.sub && <div style={{ fontSize: 12, fontWeight: 500, opacity: 0.6 }}>{toast.sub}</div>}
            </div>
          </div>
        )}

        {askItem && askLesson && (
          <>
            <div className="overlay" onClick={() => setAskWatched(null)} />
            <div className="sheet" role="dialog" aria-label="Отметить урок">
              <div className="sheet-handle" />
              <div className="t-meta">{askItem.title}</div>
              <div className="t-h2" style={{ margin: "6px 0 8px" }}>Досмотрели «{askLesson.title}»?</div>
              <p className="t-body" style={{ marginBottom: 20 }}>Отметьте урок, чтобы он засчитался в прогресс курса и в кольцо недели.</p>
              <div style={{ display: "grid", gap: 10 }}>
                <button className="btn btn-primary btn-block" onClick={() => { completeLesson(askItem, askLesson); setAskWatched(null); }}>
                  Да, урок пройден
                </button>
                <button className="btn btn-ghost btn-block" onClick={() => setAskWatched(null)}>Еще смотрю</button>
              </div>
            </div>
          </>
        )}
      </div>
    </Ctx.Provider>
  );
}
