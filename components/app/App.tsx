"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lesson, LibraryItem, LessonState } from "@/lib/types";
import { useProgress, tgApp, initData, haptic, openLink, storageGet, storageSet } from "@/lib/client";
import { achievements, activities, bestStreak, levelOf, streak, totalXp, weekCount, WEEK_GOAL, XP } from "@/lib/gamification";
import { currentMonth, lightOf } from "@/lib/community";
import { errorText, useCommunity, type ProfileForm } from "@/lib/community-client";
import { Ctx, type AppCtx, type LibraryFilter, type Route, type Tab } from "./ctx";
import { Backdrop, BackButton, Layer, m, monthScene, type Scene } from "./dawn";
import { TabBar } from "./TabBar";
import { Home } from "./Home";
import { Calendar } from "./Calendar";
import { DirectionView, Materials } from "./Materials";
import { People, PersonView } from "./People";
import { Me, MineView, RemoveView } from "./Me";
import { Survey, Welcome } from "./Survey";
import { Library } from "./Library";
import { PathScreen } from "./Path";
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
  const [tab, setTabState] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pending, setPending] = useState<PendingWatch | null>(null);
  const [askWatched, setAskWatched] = useState<PendingWatch | null>(null);
  const [calendarDay, setCalendarDay] = useState<string>();
  // Анкета: null — закрыта, 0–3 — шаги, "hello" — приветствие после первой
  const [survey, setSurvey] = useState<number | "hello" | null>(null);
  const [lastVisit, setLastVisit] = useState<number>(0);
  const [libraryFilter, setLibraryFilterState] = useState<LibraryFilter>({ kind: "all", status: "all", query: "" });

  const { progress, setLesson, setPostDone, toggleSaved: toggleSavedRaw } = useProgress(user.id);

  const community = useCommunity(access === "ok");

  /* ── Telegram, доступ ─────────────────────────────────────── */
  useEffect(() => {
    const tg = tgApp();
    try { tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.(); } catch {}
    try { tg?.setHeaderColor?.("#0b1430"); tg?.setBackgroundColor?.("#0b1430"); tg?.setBottomBarColor?.("#0b1430"); } catch {}
    // Хранилище браузера читаем после монтирования, чтобы не ломать гидрацию
    const prev = storageGet<number>("mntr_last_visit", 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
  const push = useCallback((r: Route) => { haptic("light"); setStack((s) => [...s, r]); }, []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const setTab = useCallback((t: Tab) => { haptic("select"); setStack([]); setCalendarDay(undefined); setTabState(t); window.scrollTo(0, 0); }, []);

  /* ── Анкета ─────────────────────────────────────────────────────── */
  const { status, state: person } = community;
  const { mark, saveProfile, removeProfile: remove } = community;
  const hasProfile = !!person.profile;
  // Без анкеты приложение открывается с нее; если сервер анкет недоступен, не мешаем пользоваться остальным
  const step = survey ?? (status === "ready" && !hasProfile ? 0 : null);

  const closeSurvey = useCallback(() => { setSurvey(null); window.scrollTo(0, 0); }, []);
  const surveyBack = useCallback(() => {
    if (typeof step === "number" && step > 0) setSurvey(step - 1);
    else closeSurvey();
  }, [step, closeSurvey]);
  const editProfile = useCallback(() => { setStack([]); setTabState("me"); setSurvey(0); window.scrollTo(0, 0); }, []);

  const submitSurvey = useCallback(async (form: ProfileForm) => {
    const first = !hasProfile;
    try {
      if (!(await saveProfile(form))) return;
      haptic("success");
      if (first) { setTabState("home"); setSurvey("hello"); window.scrollTo(0, 0); }
      else { closeSurvey(); setToast({ title: "Карточка обновлена" }); }
    } catch (e) { setToast({ title: errorText(e) }); }
  }, [hasProfile, saveProfile, closeSurvey]);

  const removeProfile = useCallback(async () => {
    try {
      if (await remove()) { setStack([]); setTabState("home"); setSurvey(null); window.scrollTo(0, 0); }
    } catch (e) { setToast({ title: errorText(e) }); }
  }, [remove]);

  const markPractice = useCallback(async (month: string, week: number, done: boolean) => {
    try {
      if ((await mark(month, week, done)) && done) haptic("success");
    } catch (e) { setToast({ title: errorText(e) }); }
  }, [mark]);

  const openCalendar = useCallback((day?: string) => { setTab("calendar"); setCalendarDay(day); }, [setTab]);

  const canGoBack = step !== null ? typeof step === "number" && (step > 0 || hasProfile) : stack.length > 0;
  const goBack = step !== null ? surveyBack : pop;
  useEffect(() => {
    const bb = tgApp()?.BackButton;
    if (!bb) return;
    if (canGoBack) bb.show(); else bb.hide();
    bb.onClick(goBack);
    return () => bb.offClick(goBack);
  }, [canGoBack, goBack]);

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

  const setLibraryFilter = useCallback((f: Partial<LibraryFilter>) => setLibraryFilterState((cur) => ({ ...cur, ...f })), []);

  const ctx: AppCtx = {
    user, items, loading, error, progress, acts, stats, badges, newIds, tab, setTab, libraryFilter, setLibraryFilter,
    push, pop, depth: stack.filter((r) => r.type === "item" || r.type === "lesson").length, openLesson, watchInTelegram, completeLesson, resetLesson, touchLesson,
    setArticleDone, toggleSaved, community, markPractice, editProfile, removeProfile, openCalendar,
  };

  if (access === "denied" || access === "outside") return <Gate reason={access} />;
  const month = currentMonth(person.today);
  if (access === "loading" || status === "loading") {
    return <div className="app"><Backdrop {...monthScene(month.id, 0)} /><main className={m("view bare")}><p className={m("center")}>Загружаем…</p></main></div>;
  }

  const top = stack[stack.length - 1];
  const askItem = askWatched && items.find((i) => i.id === askWatched.itemId);
  const askLesson = askItem?.lessons.find((l) => l.key === askWatched?.key);

  const scene: Scene =
    typeof step === "number" ? monthScene(month.id, step)
    : step === "hello" ? monthScene(month.id, 4)
    : { home: monthScene(month.id, lightOf(person.done, month)), calendar: { src: "bg-dune" }, people: { src: "bg-hill" }, materials: { src: "bg-sea" }, me: { src: "bg-sea" } }[tab];
  const deep = top && ["item", "lesson", "notes"].includes(top.type); // на этих экранах навигация не нужна

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <Backdrop {...scene} />
        {typeof step === "number" && (
          <Survey profile={person.profile} firstName={user.firstName} username={person.username} step={step} setStep={setSurvey} onBack={surveyBack} onSave={submitSurvey} />
        )}
        {step === "hello" && <Welcome onOpen={closeSurvey} />}
        {step === null && (
          <>
            <div style={top ? { visibility: "hidden" } : undefined}>
              {tab === "home" && <Home />}
              {tab === "calendar" && <Calendar key={calendarDay || "now"} start={calendarDay} />}
              {tab === "materials" && <Materials />}
              {tab === "people" && <People />}
              {tab === "me" && <Me />}
            </div>
            {stack.map((r, i) => {
              const hidden = r !== top;
              if (r.type === "library" || r.type === "path") {
                return (
                  <Layer key={i} hidden={hidden}>
                    <div className="topbar"><BackButton onClick={pop} /></div>
                    {r.type === "library" ? <Library /> : <PathScreen />}
                  </Layer>
                );
              }
              if (r.type === "direction") return <Layer key={i} hidden={hidden}><DirectionView dir={r.key} /></Layer>;
              if (r.type === "person") return <Layer key={i} hidden={hidden}><PersonView id={r.id} /></Layer>;
              if (r.type === "mine") return <Layer key={i} hidden={hidden}><MineView /></Layer>;
              if (r.type === "remove") return <Layer key={i} hidden={hidden}><RemoveView /></Layer>;
              return null;
            })}
            {top?.type === "item" && <ItemView key={`i${top.id}`} id={top.id} />}
            {top?.type === "lesson" && <LessonView key={`l${top.key}`} id={top.id} lessonKey={top.key} />}
            {top?.type === "notes" && <NotesView />}
            {!deep && <TabBar />}
          </>
        )}

        {toast && (
          <div className="toast" role="status">
            {toast.ring !== undefined ? <WeekRing count={toast.ring} size={34} /> : null}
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
