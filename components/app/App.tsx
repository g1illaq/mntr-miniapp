"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lesson, LibraryItem, LessonState } from "@/lib/types";
import { api, useProgress, tgApp, initData, haptic } from "@/lib/client";
import { mayLeave } from "@/lib/lesson-upload";
import { achievements, activities, bestStreak, isFresh, levelOf, newsOf, points, streak, studyRoom, totalXp, weekCount, WEEK_GOAL, XP } from "@/lib/gamification";
import { BOOK, groupParts, isReference, noPoints, toPass } from "@/lib/lesson-parts";
import { currentMonth, doneIn, DEED_XP, GOAL_PRACTICE, lightOf, opensOn, type GoalPlan, type Outcome } from "@/lib/community";
import { errorText, useCommunity, type ProfileForm } from "@/lib/community-client";
import { Ctx, type AppCtx, type LibraryFilter, type Route, type Tab } from "./ctx";
import { Backdrop, BackButton, Layer, m, monthScene, READ_SCENE, TAB_SCENE, type Scene } from "./dawn";
import { TabBar } from "./TabBar";
import { Home } from "./Home";
import { Calendar } from "./Calendar";
import { Materials, TopicView } from "./Materials";
import { AdminView } from "./Admin";
import { BonusView } from "./Bonuses";
import { TipsView } from "./Tips";
import { RatingView } from "./Rating";
import { SprintView } from "./Sprint";
import { AboutView, ChatsView } from "./About";
import { GoalView } from "./Goal";
import { People, PersonView } from "./People";
import { Me, RemoveView } from "./Me";
import { Survey, Welcome } from "./Survey";
import { Library } from "./Library";
import { PathScreen } from "./Path";
import { ItemView } from "./ItemView";
import { FileView } from "./FileView";
import { LessonView, pendingLesson } from "./LessonView";
import { NotesView } from "./NotesView";
import { Gate } from "./Gate";
import { OPEN_TO_ALL } from "@/lib/open";
import { WeekRing } from "./Ring";

interface Toast { title: string; sub?: string; ring?: number }

const FULL = "баллы за учёбу в этом месяце уже набраны";
export default function App() {
  const [user, setUser] = useState<AppCtx["user"]>({ id: null, firstName: "", photo: null });
  const [access, setAccess] = useState<"loading" | "ok" | "denied" | "offer" | "preview" | "outside" | "closed" | "offline" | "stale">("loading");
  const [files, setItems] = useState<LibraryItem[]>([]);
  const items = useMemo(() => files.map(groupParts), [files]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [admin, setAdmin] = useState(false);
  const [calendarDay, setCalendarDay] = useState<string>();
  // Анкета: null — закрыта, 0–3 — шаги, "hello" — приветствие после первой
  const [survey, setSurvey] = useState<number | "hello" | null>(null);
  const [libraryFilter, setLibraryFilterState] = useState<LibraryFilter>({ kind: "all", status: "all", query: "" });

  const { progress, setLesson, setPostDone, toggleSaved: toggleSavedRaw } = useProgress(user.id);

  const community = useCommunity(access === "ok");

  /* ── Telegram, доступ ─────────────────────────────────────── */
  useEffect(() => {
    const tg = tgApp();
    try { tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.(); } catch {}
    try { tg?.setHeaderColor?.("#0b1430"); tg?.setBackgroundColor?.("#0b1430"); tg?.setBottomBarColor?.("#0b1430"); } catch {}
    const data = initData();
    if (!data) {
      // Вне Telegram: в разработке открываем как гостя, в проде просим открыть в Telegram
      if (process.env.NODE_ENV === "development") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setUser({ id: null, firstName: "Гость", photo: null });
        setAccess("ok");
      } else setAccess("outside");
      return;
    }
    const u = tg?.initDataUnsafe?.user;
    if (u) setUser({ id: u.id, firstName: u.first_name || "", photo: u.photo_url || null });
    void api("/api/community/step", { method: "POST", body: JSON.stringify({ step: "open" }) }).catch(() => {}); // для воронки в админке
    api("/api/community/access")
      .then(async (r) => {
        const d = await r.json();
        setAdmin(!!d.admin);
        // Кнопка из команды бота /admin открывает сразу админку
        if (r.ok && d.admin && new URLSearchParams(location.search).has("admin")) setStack([{ type: "admin" }]);
        // Кнопка из напоминания бота открывает спринт
        if (r.ok && new URLSearchParams(location.search).has("sprint")) setStack([{ type: "sprint" }]);
        // До открытия команда смотрит витрину глазами человека без подписки
        const preview = r.ok && !OPEN_TO_ALL && new URLSearchParams(location.search).has("offer");
        setAccess(preview ? "preview" : r.ok ? "ok" : d.error === "auth" ? "stale" : d.error === "closed" ? "closed" : d.error !== "member" ? "offline" : d.offer ? "offer" : "denied");
      })
      .catch(() => setAccess("offline"));
  }, []);

  const loadItems = useCallback(() => {
    setLoading(true);
    api("/api/library")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setItems(d.items || []); setError(null); })
      .catch(() => setError("Нет соединения. Проверьте интернет и откройте приложение снова."))
      .finally(() => setLoading(false));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (access === "ok") loadItems(); }, [access, loadItems]);

  const reload = useCallback(async () => {
    const d = await api("/api/library").then((r) => r.json()).catch(() => null);
    if (d && !d.error) setItems(d.items || []);
  }, []);

  /* ── Навигация + системная кнопка «Назад» ───────────────────────── */
  const push = useCallback((r: Route) => { haptic("light"); setStack((s) => [...s, r]); }, []);
  const pop = useCallback(() => { if (mayLeave()) setStack((s) => s.slice(0, -1)); }, []);
  const setTab = useCallback((t: Tab) => { if (!mayLeave()) return; haptic("select"); setStack([]); setCalendarDay(undefined); setTabState(t); window.scrollTo(0, 0); }, []);

  /* ── Анкета ─────────────────────────────────────────────────────── */
  const { status, state: person } = community;
  const { mark, saveGoal, saveReview: sendReview, saveProfile, removeProfile: remove } = community;
  const hasProfile = !!person.profile;
  // Без анкеты дальше не пускаем: пока она не заполнена, вместо приложения открыта она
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

  const markPractice = useCallback(async (month: string, week: number, done: boolean, text?: string) => {
    try {
      if (!(await mark(month, week, done, text))) return false;
      if (done) { haptic("success"); setToast({ title: "Практика засчитана", sub: `+${points(DEED_XP.practice)}` }); }
      return true;
    } catch (e) { setToast({ title: errorText(e) }); return false; }
  }, [mark]);
  const saveReview = useCallback(async (month: string, review: { text: string; outcome: Outcome }) => {
    try {
      if (!(await sendReview(month, review))) return false;
      haptic("success"); setToast({ title: "Итог месяца записан", sub: `+${points(DEED_XP.review)}` });
      return true;
    } catch (e) { setToast({ title: errorText(e) }); return false; }
  }, [sendReview]);

  // Практика «Запишите цель» отмечается сама, когда цель записана
  const goalMonth = currentMonth(person.today), goalWeekNo = goalMonth.practices.indexOf(GOAL_PRACTICE);
  const goalDue = status === "ready" && goalWeekNo >= 0 && !!person.goals[goalMonth.id] && !doneIn(person.done, goalMonth).includes(goalWeekNo) && opensOn(goalMonth.id, goalWeekNo) <= person.today;
  useEffect(() => { if (goalDue) mark(goalMonth.id, goalWeekNo, true).catch(() => {}); }, [goalDue, goalMonth.id, goalWeekNo, mark]);

  const setGoal = useCallback(async (month: string, text: string, plan?: GoalPlan) => {
    try {
      if (!(await saveGoal(month, text, plan))) return false;
      haptic("success");
      return true;
    } catch (e) { setToast({ title: errorText(e) }); return false; }
  }, [saveGoal]);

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
  const room = useMemo(() => studyRoom(items, progress), [items, progress]);
  // Сколько принесёт урок или статья, если отметить сейчас
  const gain = useCallback((item: LibraryItem, lesson: Lesson | null) => (isFresh(item, lesson, Date.now()) ? Math.min(room.fresh, XP.fresh) : Math.min(room.base, XP.old)), [room]);
  const badges = useMemo(() => achievements(items, progress, acts), [items, progress, acts]);

  const news = useMemo(() => newsOf(items), [items]);
  const newIds = useMemo(() => new Set(news.map((n) => n.item.id)), [news]);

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

  const completeLesson = useCallback((item: LibraryItem, lesson: Lesson, patch?: Partial<LessonState>) => {
    if (progress.lessons[lesson.key]?.status === "completed") return;
    setLesson(lesson.key, { ...patch, status: "completed", completedAt: new Date().toISOString() });
    haptic("success");
    const weekAfter = stats.week + 1;
    const courseDone = toPass(item.lessons).every((l) => l.key === lesson.key || progress.lessons[l.key]?.status === "completed");
    const got = gain(item, lesson); // больше месячного потолка не обещаем
    const sub = (text = "") => [noPoints(item.messageId) ? "" : got > 0 ? `+${points(got)}` : FULL, text].filter(Boolean).join(" · ");
    if (courseDone && item.lessons.length > 1) setToast({ title: "Курс пройден", sub: sub(), ring: weekAfter });
    else if (weekAfter === WEEK_GOAL) setToast({ title: "Кольцо недели замкнуто", sub: sub(`${WEEK_GOAL} из ${WEEK_GOAL}`), ring: weekAfter });
    else setToast({ title: lesson.label === BOOK ? "Учебник просмотрен" : "Урок пройден", sub: sub(`неделя ${Math.min(weekAfter, WEEK_GOAL)} из ${WEEK_GOAL}`), ring: weekAfter });
  }, [gain, progress.lessons, setLesson, stats.week]);

  const resetLesson = useCallback((lesson: Lesson) => setLesson(lesson.key, null), [setLesson]);

  const openLesson = useCallback((item: LibraryItem, lesson: Lesson) => {
    if (!progress.lessons[lesson.key] && !pendingLesson(lesson) && !isReference(lesson)) setLesson(lesson.key, { status: "started" });
    push({ type: "lesson", id: item.id, key: lesson.key });
  }, [progress.lessons, push, setLesson]);

  const setArticleDone = useCallback((item: LibraryItem, done: boolean) => {
    setPostDone(item.id, done);
    if (done) {
      haptic("success");
      setToast({ title: "Отмечено как прочитанное", sub: gain(item, null) > 0 ? `+${points(gain(item, null))}` : FULL, ring: stats.week + 1 });
    }
  }, [gain, setPostDone, stats.week]);

  const toggleSaved = useCallback((id: number) => {
    haptic("light");
    const was = progress.saved.includes(String(id));
    toggleSavedRaw(String(id));
    setToast({ title: was ? "Убрано из избранного" : "Сохранено в избранное" });
  }, [progress.saved, toggleSavedRaw]);

  const setLibraryFilter = useCallback((f: Partial<LibraryFilter>) => setLibraryFilterState((cur) => ({ ...cur, ...f })), []);

  const ctx: AppCtx = {
    user, items, files, loading, error, progress, acts, stats, badges, news, newIds, tab, setTab, libraryFilter, setLibraryFilter,
    push, pop, depth: stack.filter((r) => r.type === "item" || r.type === "lesson").length, openLesson, admin, reload, completeLesson, resetLesson, touchLesson,
    setArticleDone, toggleSaved, community, markPractice, saveReview, room: room.base, setGoal, editProfile, removeProfile, openCalendar,
  };

  if (access !== "loading" && access !== "ok") return <Gate reason={access} enter={() => setAccess("ok")} />;
  const month = currentMonth(person.today);
  if (access === "loading" || status === "loading") {
    return <div className="app"><Backdrop {...monthScene(month.id, 0)} /><main className={m("view bare")}><p className={m("center")}>Загружаем…</p></main></div>;
  }

  if (status === "off") {
    return (
      <div className="app"><Backdrop {...monthScene(month.id, 0)} /><main className={m("view bare")}>
        <div className={m("grow")} />
        <section className={m("panel")}>
          <h2>Не получилось загрузить вашу анкету</h2>
          <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>Проверьте интернет и попробуйте ещё раз.</p>
          <button className={m("main")} onClick={community.retry}>Попробовать ещё раз</button>
        </section>
      </main></div>
    );
  }

  // Файл открывается поверх урока, сам урок под ним остаётся на месте
  const last = stack[stack.length - 1], file = last?.type === "file" ? last : null;
  const top = file ? stack[stack.length - 2] : last;

  const deep = top && ["item", "lesson", "notes", "admin", "goal"].includes(top.type); // на этих экранах навигация не нужна
  const scene: Scene =
    typeof step === "number" ? monthScene(month.id, step)
    : step === "hello" ? monthScene(month.id, 4)
    : deep ? READ_SCENE
    : tab === "home" ? monthScene(month.id, lightOf(person.done, month)) : TAB_SCENE;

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
              if (r.type === "topic") return <Layer key={i} hidden={hidden}><TopicView topic={r.key} chat={r.chat} /></Layer>;
              if (r.type === "admin") return <Layer key={i} hidden={hidden}><AdminView post={r.post} topic={r.topic} chat={r.chat} member={r.member} /></Layer>;
              if (r.type === "person") return <Layer key={i} hidden={hidden}><PersonView id={r.id} /></Layer>;
              if (r.type === "rating") return <Layer key={i} hidden={hidden}><RatingView /></Layer>;
              if (r.type === "sprint") return <Layer key={i} hidden={hidden}><SprintView /></Layer>;
              if (r.type === "about") return <Layer key={i} hidden={hidden}><AboutView /></Layer>;
              if (r.type === "chats") return <Layer key={i} hidden={hidden}><ChatsView /></Layer>;
              if (r.type === "bonus") return <Layer key={i} hidden={hidden}><BonusView id={r.key} /></Layer>;
              if (r.type === "tips") return <Layer key={i} hidden={hidden}><TipsView /></Layer>;
              if (r.type === "goal") return <Layer key={i} hidden={hidden}><GoalView start={r.step} review={r.review} /></Layer>;
              if (r.type === "remove") return <Layer key={i} hidden={hidden}><RemoveView /></Layer>;
              return null;
            })}
            {top?.type === "item" && <ItemView key={`i${top.id}`} id={top.id} />}
            {top?.type === "lesson" && <LessonView key={`l${top.key}`} id={top.id} lessonKey={top.key} />}
            {top?.type === "notes" && <NotesView />}
            {file && <FileView key={file.src} src={file.src} name={file.name} kind={file.kind} />}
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
      </div>
    </Ctx.Provider>
  );
}
