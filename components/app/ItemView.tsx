"use client";

import { useState } from "react";
import type { Lesson, LessonState, LibraryItem } from "@/lib/types";
import { courseProgress, formatDate, formatDuration, lessonShare, plural, studyTime } from "@/lib/gamification";
import { humanDate } from "@/lib/community";
import { isReference, lessonCount, lessonName, toPass } from "@/lib/lesson-parts";
import { useApp, unit } from "./ctx";
import { Bonuses } from "./Bonuses";
import { BackButton, Layer, m } from "./dawn";
import { Prose } from "./Prose";
import { IconBookmark, IconCheck, IconFile } from "./icons";
import { LessonView, pendingLesson } from "./LessonView";
import { topicTitle } from "./topics";
import { LessonRing } from "./Ring";
import { DiscussButton } from "./Tips";

export function TopBar({ item }: { item?: LibraryItem }) {
  const { pop, progress, toggleSaved, admin, push } = useApp();
  const saved = item && progress.saved.includes(String(item.id));
  return (
    <div className="topbar">
      <BackButton onClick={pop} />
      {item && (
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {admin && <button style={{ width: "auto", padding: "0 18px", fontSize: 14, fontWeight: 600 }} onClick={() => push({ type: "admin", post: item.id })}>Управлять</button>}
        <button onClick={() => toggleSaved(item.id)} aria-label={saved ? "Убрать из избранного" : "В избранное"}>
          <IconBookmark size={22} filled={!!saved} />
        </button>
        </span>
      )}
    </div>
  );
}

export function ItemView({ id }: { id: number }) {
  const { items, pop } = useApp();
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  if (item.kind === "promo" && !item.topic) return <Layer><main className={m("view")}><BackButton onClick={pop} /><Bonuses /></main></Layer>;
  // Видео из одного урока сразу открываем плеером
  if (item.kind === "video" && item.lessons.length === 1) return <LessonView id={item.id} lessonKey={item.lessons[0].key} />;
  return item.lessons.length > 0 || item.kind === "course" || (item.kind === "collection" && item.topic === "library") ? <CourseView item={item} /> : <ArticleView item={item} />;
}

// Синяя шапка экрана: где мы и как называется
export function Hero({ over, title }: { over?: string; title: string }) {
  return <header className="hero">{over && <small>{over}</small>}<h1>{title}</h1></header>;
}

export const releasedCount = (i: LibraryItem) => lessonCount({ ...i, lessons: i.lessons.filter((l) => !pendingLesson(l)) });

// Четыре числа о курсе: сколько уроков, сколько времени, сколько вышло и сколько пройдено
// В теме лежат и видео, и тексты, и файлы, поэтому там считаем материалы
export function Stats({ list, topic = false }: { list: LibraryItem[]; topic?: boolean }) {
  const { progress } = useApp();
  const total = list.reduce((n, i) => n + lessonCount(i), 0);
  const out = list.reduce((n, i) => n + releasedCount(i), 0);
  const done = list.reduce((n, i) => n + courseProgress(i, progress).done, 0);
  const { sec, more } = studyTime(list);
  const books = list[0]?.topic === "library";
  const u = unit(topic ? "collection" : list[0].kind);
  const cells: [string, string][] = [];
  if (total) cells.push([`${total}`, `${plural(total, u.one, u.few, u.many)} всего`]);
  if (sec) cells.push([formatDuration(sec), (more ? "минимум " : "") + (books ? "на всё" : "на весь курс")]);
  if (total) cells.push([`${out}`, out < total ? `уже вышло, впереди ещё ${total - out}` : "вышло, доступны все"], [`${done}`, "пройдено вами"]);
  return cells.length ? <div className="stat-grid">{cells.map(([n, t]) => <div key={t}><b>{n}</b><small>{t}</small></div>)}</div> : null;
}

function lessonNote(l: Lesson, s?: LessonState): string {
  if (s?.status === "completed") return s.completedAt ? `Пройден ${formatDate(s.completedAt)}` : "Пройден";
  if (pendingLesson(l)) return l.releaseOn ? `Выйдет ${humanDate(l.releaseOn)}` : "Скоро";
  if (!s) return "";
  const share = Math.round(lessonShare(l, s) * 100);
  return `Начат ${formatDate(s.startedAt)}${share ? `, просмотрено ${share}%` : ""}`;
}

// Уроки подряд с одним разделом собираем в отдельный блок
function modulesOf(lessons: Lesson[]) {
  const out: { name: string | null; lessons: Lesson[] }[] = [];
  for (const l of lessons) {
    const last = out[out.length - 1];
    if (last && last.name === (l.module || null)) last.lessons.push(l); else out.push({ name: l.module || null, lessons: [l] });
  }
  return out;
}

function LessonRow({ item, lesson: l, next }: { item: LibraryItem; lesson: Lesson; next: boolean }) {
  const { progress, openLesson } = useApp();
  const s = progress.lessons[l.key], pending = pendingLesson(l), note = isReference(l) ? "" : lessonNote(l, s), share = lessonShare(l, s);
  const name = lessonName(l, unit(item.kind).Title);
  return (
    <button className="lesson" data-next={next} data-soon={pending} onClick={() => openLesson(item, l)}>
      {isReference(l) ? <i style={{ flex: "none", width: 42, height: 42, display: "grid", placeItems: "center" }}><IconFile size={22} /></i> : <LessonRing share={share} size={42} />}
      <span>
        <b>{l.title}</b>
        <small>{[name, l.kind === "document" ? "файл" : l.kind === "text" ? "текст" : "видео", l.duration ? formatDuration(l.duration) : ""].filter(Boolean).join(", ")}</small>
        {note && <small className="state">{note}</small>}
      </span>
    </button>
  );
}

function CourseView({ item }: { item: LibraryItem }) {
  const { progress, openLesson } = useApp();
  const [aboutOpen, setAboutOpen] = useState(false);
  const p = courseProgress(item, progress);
  // Продолжаем с урока, который уже можно открыть
  const next = toPass(item.lessons).find((l) => !pendingLesson(l) && progress.lessons[l.key]?.status !== "completed");
  const u = unit(item.kind), total = item.lessons.length;
  const makhraj = item.lessons.filter((l) => l.label === "Махрадж").length;
  const groups = modulesOf(item.lessons), split = groups.some((g) => g.name);

  return (
    <div className="push read light">
      <TopBar item={item} />
      <Hero over={topicTitle(item.topic)} title={item.title} />
      <div className="sheet-body">
        {(item.subtitle || item.body) && (
          <section className="panel lead">
            <h2>{item.topic === "library" ? "Что здесь" : "О чём курс"}</h2>
            {item.subtitle && <p>{item.subtitle}</p>}
            {makhraj > 0 && <p>Кроме уроков внутри <strong>{makhraj}</strong> {plural(makhraj, "видео", "видео", "видео")} о махрадже.</p>}
            {item.body && (
              <>
                <button className="more" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen}>{aboutOpen ? "Свернуть описание" : item.topic === "library" ? "Подробнее" : "Подробнее о курсе"}</button>
                {aboutOpen && <Prose text={item.body} skip={item.title} />}
              </>
            )}
          </section>
        )}
        {total > 0 && <Stats list={[item]} />}
        {!total && <section className="panel lead"><p>{u.list} скоро появятся здесь.</p></section>}
        {p.done > 0 && (
          <section className="panel lead">
            <h2>{p.complete ? "Всё пройдено" : `Пройдено ${p.done} из ${p.total}`}</h2>
            <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${p.ratio * 100}%` }} /></div>
          </section>
        )}
        {next && <button className="btn btn-primary btn-block" onClick={() => openLesson(item, next)}>{p.started ? `Продолжить: ${lessonName(next, u.Title).toLowerCase()}` : "Начать"}</button>}

        {total > 0 && <h2 className="split">{split ? "Разделы" : u.list}<b>{split ? groups.length : toPass(item.lessons).length}</b></h2>}
        {groups.map((g, k) => (
          <section key={g.lessons[0].key} className="panel lessons">
            {split && <h3><i>{k + 1}</i><span>{g.name || u.list}<small>{g.lessons.length} {plural(g.lessons.length, u.one, u.few, u.many)}</small></span></h3>}
            {g.lessons.map((l) => <LessonRow key={l.key} item={item} lesson={l} next={next?.key === l.key && p.started} />)}
          </section>
        ))}
      </div>
    </div>
  );
}

function ArticleView({ item }: { item: LibraryItem }) {
  const { progress, setArticleDone } = useApp();
  const doneAt = progress.posts[String(item.id)];
  return (
    <div className="push read light">
      <TopBar item={item} />
      <Hero over={topicTitle(item.topic)} title={item.title} />
      <article className="sheet-body">
        <section className="panel lead"><Prose text={item.body} skip={item.title} /></section>
        {doneAt ? (
          <div className="panel" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
            <span className="node" data-s="completed"><IconCheck size={12} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontWeight: 600 }}>Прочитано</span>
              <span className="t-meta">{formatDate(doneAt, true)}</span>
            </span>
            <button className="t-meta" onClick={() => setArticleDone(item, false)}>Отменить</button>
          </div>
        ) : (
          <button className="btn btn-primary btn-block" onClick={() => setArticleDone(item, true)}>Отметить прочитанным</button>
        )}
        <DiscussButton />
      </article>
    </div>
  );
}
