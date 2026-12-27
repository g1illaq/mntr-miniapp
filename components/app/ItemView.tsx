"use client";

import { Fragment, useState } from "react";
import type { Lesson, LessonState, LibraryItem } from "@/lib/types";
import { courseProgress, formatDate, formatDuration, lessonShare, plural, studyTime } from "@/lib/gamification";
import { humanDate } from "@/lib/community";
import { lessonCount, lessonName } from "@/lib/lesson-parts";
import { useApp, unit } from "./ctx";
import { Bonuses } from "./Bonuses";
import { BackButton, Layer, m } from "./dawn";
import { Prose } from "./Prose";
import { IconBookmark, IconCheck } from "./icons";
import { LessonView, pendingLesson } from "./LessonView";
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
  return item.lessons.length > 0 || item.kind === "course" ? <CourseView item={item} /> : <ArticleView item={item} />;
}

// Плашки блока: сколько уроков и сколько времени нужно
export function Facts({ list, count }: { list: LibraryItem[]; count: string[] }) {
  const { sec, more } = studyTime(list);
  return (
    <div className="facts">
      {count.map((c) => <span key={c}>{c}</span>)}
      {sec > 0 && <span>{more ? "от " : ""}{formatDuration(sec)} на освоение</span>}
    </div>
  );
}

function lessonNote(l: Lesson, s?: LessonState): string {
  if (s?.status === "completed") return s.completedAt ? `Пройден ${formatDate(s.completedAt)}` : "Пройден";
  if (pendingLesson(l)) return l.releaseOn ? `Выйдет ${humanDate(l.releaseOn)}` : "Скоро";
  if (!s) return "";
  const share = Math.round(lessonShare(l, s) * 100);
  return `Начат ${formatDate(s.startedAt)}${share ? `, просмотрено ${share}%` : ""}`;
}

function CourseView({ item }: { item: LibraryItem }) {
  const { progress, openLesson } = useApp();
  const [aboutOpen, setAboutOpen] = useState(false);
  const p = courseProgress(item, progress);
  // Продолжаем с урока, который уже можно открыть
  const next = item.lessons.find((l) => !pendingLesson(l) && progress.lessons[l.key]?.status !== "completed");
  const u = unit(item.kind), total = item.lessons.length, count = lessonCount(item);
  const makhraj = item.lessons.filter((l) => l.label === "Махрадж").length;

  return (
    <div className="push read">
      <TopBar item={item} />
      <div style={{ padding: "0 16px 48px", display: "grid", gap: 14 }}>
        <section className="panel" style={{ padding: 18 }}>
          <h1 className="t-h1" style={{ overflowWrap: "anywhere" }}>{item.title}</h1>
          {item.subtitle && <p className="t-body" style={{ marginTop: 10 }}>{item.subtitle}</p>}
          <Facts list={[item]} count={[count ? `${count} ${plural(count, u.one, u.few, u.many)}` : "", makhraj ? `${makhraj} о махрадже` : ""].filter(Boolean)} />
          {!total && <p className="t-body" style={{ marginTop: 14 }}>{u.list} скоро появятся здесь.</p>}
          {p.done > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="t-meta" style={{ marginBottom: 7 }}>{p.complete ? "Всё пройдено" : `Пройдено ${p.done} из ${p.total}`}</div>
              <div className="bar"><i style={{ width: `${p.ratio * 100}%` }} /></div>
            </div>
          )}
          {next && <button className="btn btn-primary btn-block" style={{ marginTop: 18 }} onClick={() => openLesson(item, next)}>{p.started ? `Продолжить: ${lessonName(next, u.Title).toLowerCase()}` : "Начать"}</button>}
          {item.body && (
            <>
              <button className="more" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen}>{aboutOpen ? "Свернуть описание" : "Подробнее о блоке"}</button>
              {aboutOpen && <Prose text={item.body} />}
            </>
          )}
        </section>

        {total > 0 && (
          <section className="panel" style={{ padding: "18px 8px 8px" }}>
            <h2 className="t-h2" style={{ padding: "0 10px 6px" }}>{u.list}</h2>
            {item.lessons.map((l, idx) => {
              const s = progress.lessons[l.key], pending = pendingLesson(l), note = lessonNote(l, s);
              return (
                <Fragment key={l.key}>
                  {l.module && l.module !== item.lessons[idx - 1]?.module && <h3 className="module">{l.module}</h3>}
                  <button className="lesson" data-next={next?.key === l.key && p.started} data-soon={pending} onClick={() => openLesson(item, l)}>
                    <LessonRing share={lessonShare(l, s)} />
                    <span>
                      <b>{l.title}</b>
                      <small>{[lessonName(l, u.Title), l.kind === "document" ? "файл" : l.kind === "text" ? "текст" : "", l.duration ? formatDuration(l.duration) : ""].filter(Boolean).join(", ")}</small>
                      {note && <small className="state">{note}</small>}
                    </span>
                  </button>
                </Fragment>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}

function ArticleView({ item }: { item: LibraryItem }) {
  const { progress, setArticleDone } = useApp();
  const doneAt = progress.posts[String(item.id)];
  return (
    <div className="push read">
      <TopBar item={item} />
      <article style={{ padding: "0 16px 48px" }}>
        <section className="panel" style={{ padding: 18, marginTop: 14 }}>
          <h1 className="t-h1" style={{ marginBottom: 14, overflowWrap: "anywhere" }}>{item.title}</h1>
          <Prose text={item.body} />
        </section>

        <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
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
            <button className="btn btn-inverse btn-block" onClick={() => setArticleDone(item, true)}>Отметить прочитанным</button>
          )}
          <DiscussButton />
        </div>
      </article>
    </div>
  );
}
