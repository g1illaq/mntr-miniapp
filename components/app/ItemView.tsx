"use client";

import { Fragment, useState } from "react";
import type { LibraryItem } from "@/lib/types";
import { courseProgress, formatDate, formatDuration, nextLesson, plural } from "@/lib/gamification";
import { tgApp, openLink } from "@/lib/client";
import { useApp, KIND_LABEL, unit } from "./ctx";
import { Cover } from "./Cover";
import { Prose } from "./Prose";
import { IconBack, IconBookmark, IconCheck, IconFile, IconTelegram } from "./icons";
import { LessonView } from "./LessonView";

export function TopBar({ item }: { item?: LibraryItem }) {
  const { pop, progress, toggleSaved } = useApp();
  const inTelegram = !!tgApp()?.initData;
  const saved = item && progress.saved.includes(String(item.id));
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 48, padding: "0 12px", position: "sticky", top: 0, zIndex: 5, background: "var(--bg)" }}>
      {!inTelegram ? (
        <button onClick={pop} className="pill pill-plain" style={{ height: 34, paddingLeft: 6 }}><IconBack size={18} /> Назад</button>
      ) : <span />}
      {item && (
        <button onClick={() => toggleSaved(item.id)} aria-label={saved ? "Убрать из избранного" : "В избранное"} style={{ padding: 8, color: saved ? "var(--blue-text)" : "var(--muted)" }}>
          <IconBookmark size={22} filled={!!saved} />
        </button>
      )}
    </div>
  );
}

export function ItemView({ id }: { id: number }) {
  const { items } = useApp();
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  // Видео из одного урока сразу открываем плеером
  if (item.kind === "video" && item.lessons.length === 1) return <LessonView id={item.id} lessonKey={item.lessons[0].key} />;
  return item.lessons.length > 0 || item.kind === "course" ? <CourseView item={item} /> : <ArticleView item={item} />;
}

function CourseView({ item }: { item: LibraryItem }) {
  const { progress, openLesson, setArticleDone } = useApp();
  const [aboutOpen, setAboutOpen] = useState(false);
  const p = courseProgress(item, progress);
  const next = nextLesson(item, progress);
  const stubs = item.lessons.some((l) => l.kind === "stub");
  const u = unit(item.kind);
  const isCourse = item.kind === "course";

  const start = () => next && openLesson(item, next);

  return (
    <div className="push">
      <TopBar item={item} />
      <div style={{ padding: "0 20px 48px" }}>
        <Cover src={item.cover} title={item.title} radius={24} />
        <div className="t-meta" style={{ marginTop: 18 }}>{KIND_LABEL[item.kind]}, {formatDate(item.publishedAt)}</div>
        <h1 className="t-h1" style={{ marginTop: 6 }}>{item.title}</h1>
        {item.subtitle && <p className="t-body" style={{ marginTop: 10 }}>{item.subtitle}</p>}

        {item.lessons.length > 0 ? (
          <div className="panel" style={{ padding: 16, marginTop: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontWeight: 650 }}>{p.complete ? (isCourse ? "Курс пройден" : "Все изучено") : `Пройдено ${p.done} из ${p.total}`}</span>
              <span className="t-meta">{item.totalDuration ? formatDuration(item.totalDuration) : `${p.total} ${plural(p.total, u.one, u.few, u.many)}`}</span>
            </div>
            <div className="bar" style={{ margin: "12px 0 16px" }}><i style={{ width: `${p.ratio * 100}%` }} /></div>
            {next ? (
              <button className="btn btn-primary btn-block" onClick={start}>
                {p.started ? `Продолжить: ${u.one} ${next.position}` : isCourse ? "Начать с первого урока" : "Начать с первого материала"}
              </button>
            ) : (
              <p className="t-body" style={{ fontSize: 14 }}>Все {u.many} отмечены. Заметки к ним лежат в профиле.</p>
            )}
            {item.learners > 1 && <p className="t-meta" style={{ marginTop: 10, textAlign: "center" }}>{isCourse ? "Курс проходят" : "Изучают"} {item.learners} {plural(item.learners, "участник", "участника", "участников")}</p>}
          </div>
        ) : (
          <div className="panel" style={{ padding: 16, marginTop: 22 }}>
            <p className="t-body" style={{ fontSize: 14 }}>{u.list} лежат в комментариях к посту. Откройте их в Telegram, а когда пройдете все, отметьте здесь.</p>
            <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
              {item.tgLink && <button className="btn btn-primary btn-block" onClick={() => openLink(`${item.tgLink}?thread=${item.messageId}`)}><IconTelegram size={20} /> {u.list} в Telegram</button>}
              <button className={`btn btn-block ${p.complete ? "btn-ghost" : "btn-inverse"}`} onClick={() => setArticleDone(item, !p.complete)}>
                {p.complete ? "Отменить отметку" : isCourse ? "Отметить курс пройденным" : "Отметить изученным"}
              </button>
            </div>
          </div>
        )}

        {stubs && (
          <p className="t-meta" style={{ marginTop: 12 }}>
            Видео лежат в комментариях к посту и открываются в Telegram. Когда вернетесь, приложение спросит, досмотрели ли вы.
          </p>
        )}

        {item.lessons.length > 0 && (
          <section style={{ marginTop: 30 }}>
            <h2 className="t-h2" style={{ marginBottom: 8 }}>{u.list}</h2>
            <div className="lesson-list" style={{ margin: "0 -12px" }}>
              {item.lessons.map((l, idx) => {
                const s = progress.lessons[l.key];
                const isNext = next?.key === l.key && p.started;
                const moduleStart = l.module && l.module !== item.lessons[idx - 1]?.module;
                const moduleItems = moduleStart ? item.lessons.filter((x) => x.module === l.module) : [];
                return (
                  <Fragment key={l.key}>
                  {moduleStart && (
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "18px 16px 6px 56px", position: "relative" }}>
                      <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: "-0.01em" }}>{l.module}</span>
                      <span className="t-meta t-num" style={{ fontSize: 12, flexShrink: 0 }}>
                        {moduleItems.filter((x) => progress.lessons[x.key]?.status === "completed").length}/{moduleItems.length}
                      </span>
                    </div>
                  )}
                  <button
                    className="lesson-row"
                    data-next={isNext}
                    onClick={() => openLesson(item, l)}
                  >
                    <span className="node" data-s={s?.status || "none"} style={{ marginTop: 2 }}>
                      {s?.status === "completed" && <IconCheck size={12} />}
                    </span>
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span className="t-meta" style={{ display: "block" }}>
                        {u.Title} {l.position}
                        {l.kind === "document" && <><IconFile size={13} style={{ verticalAlign: -2, marginLeft: 6 }} /> файл</>}
                        {l.duration ? `, ${formatDuration(l.duration)}` : ""}
                      </span>
                      <span style={{ display: "block", fontWeight: 600, fontSize: 15.5, lineHeight: 1.3, marginTop: 2 }}>{l.title}</span>
                      {s?.status === "completed" && s.completedAt && <span className="t-meta t-blue" style={{ display: "block", marginTop: 3, fontSize: 12 }}>Пройден {formatDate(s.completedAt)}</span>}
                      {s?.status === "started" && <span className="t-meta" style={{ display: "block", marginTop: 3, fontSize: 12 }}>Начат {formatDate(s.startedAt)}</span>}
                    </span>
                    {l.kind === "stub" && <IconTelegram size={18} style={{ color: "var(--faint)", marginTop: 2 }} />}
                  </button>
                  </Fragment>
                );
              })}
            </div>
          </section>
        )}

        {item.body && (
          <section style={{ marginTop: 26 }}>
            <button onClick={() => setAboutOpen((v) => !v)} style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }} aria-expanded={aboutOpen}>
              <h2 className="t-h2">{isCourse ? "О курсе" : "Описание"}</h2>
              <span className="t-meta">{aboutOpen ? "Свернуть" : "Развернуть"}</span>
            </button>
            {aboutOpen && <div style={{ marginTop: 12 }}><Prose text={item.body} /></div>}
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
    <div className="push">
      <TopBar item={item} />
      <article style={{ padding: "0 20px 48px" }}>
        <Cover src={item.cover} title={item.title} radius={24} />
        <div className="t-meta" style={{ marginTop: 18 }}>{KIND_LABEL[item.kind]}, {formatDate(item.publishedAt)}</div>
        <h1 className="t-h1" style={{ marginTop: 6, marginBottom: 18 }}>{item.title}</h1>
        <Prose text={item.body} />

        <div style={{ marginTop: 28, display: "grid", gap: 10 }}>
          {doneAt ? (
            <div className="panel" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
              <span className="node" data-s="completed"><IconCheck size={12} /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 650 }}>Прочитано</span>
                <span className="t-meta">{formatDate(doneAt, true)}</span>
              </span>
              <button className="t-meta" onClick={() => setArticleDone(item, false)}>Отменить</button>
            </div>
          ) : (
            <button className="btn btn-inverse btn-block" onClick={() => setArticleDone(item, true)}>Отметить прочитанным</button>
          )}
          {item.tgLink && (
            <button className="btn btn-ghost btn-block" onClick={() => openLink(item.tgLink!)}>
              <IconTelegram size={20} /> Обсудить в канале
            </button>
          )}
        </div>
      </article>
    </div>
  );
}
