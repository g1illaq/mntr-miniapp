"use client";

import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { canPass, formatDate, formatDuration, lessonShare, NOTE_MIN, points, seenOf, XP } from "@/lib/gamification";
import { covered, embedAt, firstGap, joinRanges, splitChapters, WATCH_ENOUGH, type Range } from "@/lib/watch";
import { humanDate } from "@/lib/community";
import { api } from "@/lib/client";
import { useOpenFile } from "./FileView";
import type { Lesson } from "@/lib/types";
import { BOOK, lessonCount, lessonName, noPoints, splitsHomework } from "@/lib/lesson-parts";
import { useApp } from "./ctx";
import { LessonParts } from "./LessonParts";
import { VideoStage } from "./VideoStage";
import { Prose } from "./Prose";
import { TopBar } from "./ItemView";
import { LessonRing } from "./Ring";
import { IconCheck, IconChevron, IconFile } from "./icons";

// Урок есть в плане, но смотреть в приложении пока нечего
export const pendingLesson = (l: Lesson) => l.kind !== "text" && !l.playable;

const SPEEDS = [1, 1.25, 1.5, 2];
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export function LessonView({ id, lessonKey }: { id: number; lessonKey: string }) {
  const { items, progress, completeLesson, resetLesson, touchLesson, openLesson, push, pop, depth } = useApp();
  const item = items.find((i) => i.id === id);
  const lesson = item?.lessons.find((l) => l.key === lessonKey);
  const state = lesson ? progress.lessons[lesson.key] : undefined;

  const open = useOpenFile();
  const video = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const lastSync = useRef(0);
  const seen = useRef<Range[]>(seenOf(state)); // какие отрезки видео просмотрены
  const last = useRef<number | null>(null);    // откуда продолжается текущий отрезок
  const [at, setAt] = useState(state?.positionSec || 0);
  const [gap, setGap] = useState<number | null>(null); // пропущенное место, если перескочили вперёд
  const [ratio, setRatio] = useState(16/9);
  const [speed, setSpeed] = useState(1);
  const [source, setSource] = useState<{ src?: string; embed?: string } | null>(null);
  const [problem, setProblem] = useState("");
  const [tries, setTry] = useState(0);
  const [note, setNote] = useState(state?.note || "");
  const [noteSaved, setNoteSaved] = useState(false);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed, source]);

  // Ссылку на видео сервер выдаёт участнику на несколько часов
  const lessonId = lesson?.playable ? lesson.lessonId : null;
  useEffect(() => {
    if (!lessonId) return;
    let live = true;
    api(`/api/community/video?id=${lessonId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (live) { setProblem(""); setSource(d); } })
      .catch(() => { if (live) setProblem("Не получилось загрузить. Проверьте интернет и попробуйте ещё раз."); });
    return () => { live = false; };
  }, [lessonId, tries]);

  if (!item || !lesson) return null;
  const idx = item.lessons.findIndex((l) => l.key === lesson.key);
  const next = item.lessons[idx + 1] || null;
  const done = state?.status === "completed";
  const isVideo = lesson.kind === "video" || lesson.kind === "stub";
  const inApp = lesson.kind === "video" && !!source?.src; // свой плеер: скорость и автозачёт
  // Отметить руками можно видео по ссылке, текст и файл. Видео в приложении засчитывается само
  const free = noPoints(item.messageId), book = lesson.label === BOOK, homework = splitsHomework(item.messageId);
  const byHand = (free && !pendingLesson(lesson)) || lesson.external || (!isVideo && !pendingLesson(lesson));
  const single = item.lessons.length === 1;

  const { text, chapters } = splitChapters(lesson.description);
  const chapter = chapters.reduce((n, c, i) => (c.at <= at + 0.5 ? i : n), -1);

  const save = () => {
    if (covered(seen.current) > 1) touchLesson(lesson, { positionSec: video.current?.currentTime || 0, watched: seen.current });
  };
  // Засчитываем только то, что реально проигралось: перемотка начинает новый отрезок
  const onTime = (e: SyntheticEvent) => {
    const v = video.current;
    if (!v || !v.duration || v.seeking) return;
    const now = v.currentTime;
    if (last.current !== null && now > last.current) seen.current = joinRanges(seen.current, [[last.current, now]]);
    last.current = now;
    if (Math.abs(now - at) >= 1) setAt(now);
    if (!done && covered(seen.current) >= v.duration * WATCH_ENOUGH) return completeLesson(item, lesson, { positionSec: now, watched: seen.current });
    if (e.timeStamp - lastSync.current > 15000) { lastSync.current = e.timeStamp; save(); }
  };
  const onSeeked = () => {
    const v = video.current;
    if (!v) return;
    last.current = v.currentTime;
    setAt(v.currentTime);
    const g = firstGap(seen.current);
    setGap(!done && v.currentTime > g + 2 ? g : null);
  };
  const onMeta = () => {
    const v = video.current, pos = state?.positionSec || 0;
    if (v?.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
    if (v && pos > 5 && pos < v.duration - 10) v.currentTime = pos;
    else last.current = v?.currentTime ?? 0;
  };
  const jump = (sec: number) => {
    const v = video.current;
    if (source?.embed) setSource({ embed: embedAt(source.embed, sec) });
    else if (v) { v.currentTime = Math.min(sec, Math.max(0, (v.duration || sec) - 1)); v.play().catch(() => {}); }
    setAt(sec);
    screen.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveNote = () => {
    if ((state?.note || "") === note) return;
    touchLesson(lesson, { note: note.trim() || null });
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1800);
  };

  // Отменили отметку: смотреть заново с начала, иначе урок сразу засчитался бы ещё раз
  const reset = () => {
    const v = video.current;
    seen.current = []; last.current = 0;
    setGap(null);
    if (v) { v.pause(); v.currentTime = 0; }
    setNote("");
    resetLesson(lesson);
  };

  const goNext = () => {
    if (!next) return;
    pop();
    openLesson(item, next);
  };

  return (
    <div className="push read" ref={screen}>
      <TopBar item={single ? item : undefined} />
      <div style={{ padding: "0 16px 48px" }}>
        {lesson.kind !== "text" && (
        <VideoStage active={!!(source?.embed || inApp)} ratio={ratio}>
          {source?.embed ? (
            <iframe src={source.embed} title={lesson.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen style={{ width: "100%", height: "100%", border: 0, display: "block" }} />
          ) : isVideo && source?.src ? (
            <video
              ref={video}
              src={source.src}
              poster={lesson.thumb || undefined}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={onTime}
              onSeeking={() => { last.current = null; }}
              onSeeked={onSeeked}
              onPause={save}
              onLoadedMetadata={onMeta}
              onError={() => { setSource(null); setProblem("Видео не открылось. Проверьте интернет и попробуйте ещё раз."); }}
              style={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }}
            />
          ) : (
            // Фирменный постер: пока видео нет, грузится или вместо видео файл
            <span className="cover-gen" style={{ textAlign: "left", padding: "18px 20px" }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "rgba(244,245,247,.8)" }}>{lesson.module || item.title}</span>
              <span>
                <span className="t-num" style={{ display: "block", fontSize: 44, fontWeight: 300, letterSpacing: "-0.05em", lineHeight: 1, color: "#fff" }}>{lesson.label ? lesson.label.match(/\d+/)?.[0].padStart(2, "0") ?? lesson.label : String(lesson.position).padStart(2, "0")}</span>
                <span role="status" style={{ display: "block", fontSize: 14, fontWeight: 600, marginTop: 8, color: "#fff" }}>
                  {problem || (pendingLesson(lesson) ? (lesson.releaseOn ? `Урок выйдет ${humanDate(lesson.releaseOn)}` : "Урок скоро появится здесь") : isVideo ? "Загружаем видео…" : "Файл к уроку")}
                </span>
              </span>
            </span>
          )}
        </VideoStage>
        )}

        {problem && lesson.playable && isVideo && <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => setTry(tries + 1)}>Попробовать ещё раз</button>}
        {!isVideo && source?.src && <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => open(source.src!, lesson.title, lesson.media === "image" ? "image" : "pdf")}><IconFile size={20} /> Открыть файл</button>}

        {inApp && (
          <div className="segmented" style={{ marginTop: 12 }} role="group" aria-label="Скорость">
            {SPEEDS.map((s) => (
              <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)} className="t-num">{s}×</button>
            ))}
          </div>
        )}

        {gap !== null && !done && <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 12 }} onClick={() => jump(gap)}>Вернуться к пропущенному, с {clock(gap)}</button>}

        <section className="panel" style={{ padding: 18, marginTop: 14 }}>
          {!single && (
            <button className="t-meta" onClick={() => (depth > 1 ? pop() : push({ type: "item", id: item.id }))} style={{ textAlign: "left", minHeight: 32 }}>
              {item.title}, {lessonName(lesson).toLowerCase()}{/\d/.test(lessonName(lesson)) && ` из ${lessonCount(item)}`}
            </button>
          )}
          <h1 className="t-h1" style={{ overflowWrap: "anywhere" }}>{single ? item.title : lesson.title}</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
            <LessonRing share={lessonShare(lesson, state)} size={30} />
            <span className="t-meta">{[
              lesson.duration ? formatDuration(lesson.duration) : "",
              state && !done ? `начат ${formatDate(state.startedAt, true)}` : "",
            ].filter(Boolean).join(", ") || (done ? "Пройден" : "Ещё не начат")}</span>
          </div>
          {text ? <div style={{ marginTop: 16 }}><Prose text={text} /></div> : single && item.subtitle && <p className="t-body" style={{ marginTop: 16 }}>{item.subtitle}</p>}
        </section>

        {chapters.length > 0 && (
          <section className="panel" style={{ padding: "18px 8px 8px", marginTop: 14 }}>
            <h2 className="t-h3" style={{ padding: "0 10px 6px" }}>Тайм-коды</h2>
            {chapters.map((c, i) => (
              <button key={`${c.at}-${i}`} className="code" disabled={!source || !isVideo} aria-current={source && i === chapter ? "true" : undefined} onClick={() => jump(c.at)}>
                <b className="t-num">{c.label}</b><span>{c.title}</span>
              </button>
            ))}
          </section>
        )}

        <LessonParts list={lesson.parts ?? []} taskId={pendingLesson(lesson) ? null : lesson.lessonId} slides={homework} />

        <div style={{ marginTop: 14 }}>
          {done ? (
            <div className="panel" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
              <span className="node" data-s="completed"><IconCheck size={12} /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 600 }}>{book ? "Учебник просмотрен" : "Урок пройден"}</span>
                <span className="t-meta">{state?.completedAt ? formatDate(state.completedAt, true) : ""}</span>
              </span>
              <button className="t-meta" onClick={reset}>Отменить</button>
            </div>
          ) : (
            byHand && (
              <button className="btn btn-inverse btn-block" disabled={!canPass(lesson, { note })} onClick={() => completeLesson(item, lesson, { note: note.trim() || null })}>
                {book ? "Просмотрел" : "Отметить пройденным"}
              </button>
            )
          )}
          {!done && byHand && !lesson.external && !canPass(lesson, { note }) && <p className="t-meta" style={{ marginTop: 8, textAlign: "center" }}>Чтобы отметить, запишите ниже главную мысль, от {NOTE_MIN} знаков</p>}
          {inApp && !done && <p className="t-meta" role="status" style={{ marginTop: 4, textAlign: "center" }}>{free ? "Если досмотрите до конца, урок отметится сам" : "Урок засчитается сам, когда посмотрите его целиком. Перескакивать по тайм-кодам можно"}</p>}
        </div>

        {!book && <section className="panel" style={{ padding: 16, marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
            <label htmlFor="note" style={{ fontWeight: 600 }}>{homework ? "Заметки для домашней работы" : "Главная мысль урока"}</label>
            <span className="t-meta" style={{ fontSize: 12 }}>{noteSaved ? "Сохранено" : free ? "" : note.trim().length < NOTE_MIN ? `+${points(XP.note)}, от ${NOTE_MIN} знаков` : `+${points(XP.note)}`}</span>
          </div>
          <textarea
            id="note"
            className="note"
            placeholder={homework ? "Что выучить, что повторить, что пока не получается" : "Что заберете в работу? Одна-две фразы своими словами."}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
          />
          <p className="t-meta" style={{ marginTop: 8, fontSize: 12 }}>Заметку видите вы и команда MNTR</p>
        </section>}

        {next && (
          <button className="next" onClick={goNext}>
            <span><small>{pendingLesson(next) ? (next.releaseOn ? `${lessonName(next)}, выйдет ${humanDate(next.releaseOn)}` : `${lessonName(next)}, скоро`) : `Дальше: ${lessonName(next).toLowerCase()}`}</small><b>{next.title}</b></span>
            <i><IconChevron size={18} /></i>
          </button>
        )}
      </div>
    </div>
  );
}
