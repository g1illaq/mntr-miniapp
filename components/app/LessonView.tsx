"use client";

import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { canPass, formatDate, formatDuration, NOTE_MIN, points, XP } from "@/lib/gamification";
import { api, openLink } from "@/lib/client";
import type { Lesson } from "@/lib/types";
import { useApp } from "./ctx";
import { Prose } from "./Prose";
import { TopBar } from "./ItemView";
import { IconCheck, IconChevron, IconFile } from "./icons";

// Урок есть в плане, но смотреть в приложении пока нечего
export const pendingLesson = (l: Lesson) => l.kind !== "text" && !l.playable;

const SPEEDS = [1, 1.25, 1.5, 2];

export function LessonView({ id, lessonKey }: { id: number; lessonKey: string }) {
  const { items, progress, completeLesson, resetLesson, touchLesson, openLesson, push, pop, depth } = useApp();
  const item = items.find((i) => i.id === id);
  const lesson = item?.lessons.find((l) => l.key === lessonKey);
  const state = lesson ? progress.lessons[lesson.key] : undefined;

  const video = useRef<HTMLVideoElement>(null);
  const lastSync = useRef(0);
  const watched = useRef(state?.positionSec || 0); // докуда видео просмотрено без пропусков
  const [skipped, setSkipped] = useState(false);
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
  const byHand = lesson.external || (!isVideo && !pendingLesson(lesson));
  const single = item.lessons.length === 1;
  const ownThumb = !!lesson.thumb && lesson.thumb !== item.cover;

  const onTime = (e: SyntheticEvent) => {
    const v = video.current;
    if (!v || !v.duration || v.seeking) return;
    watched.current = done ? v.currentTime : Math.max(watched.current, v.currentTime);
    if (!done && watched.current >= v.duration - 1) return completeLesson(item, lesson, { positionSec: watched.current });
    if (e.timeStamp - lastSync.current > 15000) {
      lastSync.current = e.timeStamp;
      savePosition();
    }
  };
  const savePosition = () => { if (watched.current > 1) touchLesson(lesson, { positionSec: watched.current }); };
  // Вперёд можно только туда, где уже были: урок засчитывается за просмотр
  const onSeeking = () => {
    const v = video.current;
    if (!v || done || v.currentTime <= watched.current + 1) return;
    v.currentTime = watched.current;
    setSkipped(true);
  };
  const onMeta = () => {
    const v = video.current;
    const pos = state?.positionSec || 0;
    if (v && pos > 5 && pos < v.duration - 10) v.currentTime = pos;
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
    watched.current = 0;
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
    <div className="push">
      <TopBar item={single ? item : undefined} />
      <div style={{ padding: "0 16px 48px" }}>
        {lesson.kind !== "text" && (
        <div style={{ borderRadius: 22, overflow: "hidden", background: "#000", aspectRatio: "16 / 9", position: "relative" }}>
          {source?.embed ? (
            <iframe src={source.embed} title={lesson.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen style={{ width: "100%", height: "100%", border: 0, display: "block" }} />
          ) : isVideo && source?.src ? (
            <video
              ref={video}
              src={source.src}
              poster={ownThumb ? lesson.thumb! : undefined}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={onTime}
              onSeeking={onSeeking}
              onPause={savePosition}
              onLoadedMetadata={onMeta}
              onError={() => { setSource(null); setProblem("Видео не открылось. Проверьте интернет и попробуйте ещё раз."); }}
              style={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }}
            />
          ) : (
            // Фирменный постер: пока видео нет, грузится или вместо видео файл
            <span className="cover-gen" style={{ textAlign: "left", padding: "18px 20px" }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "rgba(244,245,247,.8)" }}>{lesson.module || item.title}</span>
              <span>
                <span className="t-num" style={{ display: "block", fontSize: 44, fontWeight: 300, letterSpacing: "-0.05em", lineHeight: 1, color: "#fff" }}>{String(lesson.position).padStart(2, "0")}</span>
                <span role="status" style={{ display: "block", fontSize: 14, fontWeight: 600, marginTop: 8, color: "#fff" }}>
                  {problem || (pendingLesson(lesson) ? "Урок скоро появится здесь" : isVideo ? "Загружаем видео…" : "Файл к уроку")}
                </span>
              </span>
            </span>
          )}
        </div>
        )}

        {problem && lesson.playable && isVideo && <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => setTry(tries + 1)}>Попробовать ещё раз</button>}
        {!isVideo && source?.src && <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => openLink(new URL(source.src!, location.origin).href)}><IconFile size={20} /> Открыть файл</button>}

        {inApp && (
          <div className="segmented" style={{ marginTop: 12 }} role="group" aria-label="Скорость">
            {SPEEDS.map((s) => (
              <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)} className="t-num">{s}×</button>
            ))}
          </div>
        )}

        {!single && (
          <button className="t-meta" onClick={() => (depth > 1 ? pop() : push({ type: "item", id: item.id }))} style={{ marginTop: 18, textAlign: "left" }}>
            {item.title}, урок {lesson.position} из {item.lessons.length}
          </button>
        )}
        <h1 className="t-h1" style={{ marginTop: single ? 18 : 6 }}>{single ? item.title : lesson.title}</h1>
        {lesson.duration ? <div className="t-meta" style={{ marginTop: 6 }}>{formatDuration(lesson.duration)}</div> : null}
        {lesson.description ? <div style={{ marginTop: 12 }}><Prose text={lesson.description} /></div> : single && item.subtitle && <p className="t-body" style={{ marginTop: 10 }}>{item.subtitle}</p>}

        <div style={{ marginTop: 22 }}>
          {done ? (
            <div className="panel" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
              <span className="node" data-s="completed"><IconCheck size={12} /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 600 }}>Урок пройден</span>
                <span className="t-meta">{state?.completedAt ? formatDate(state.completedAt, true) : ""}</span>
              </span>
              <button className="t-meta" onClick={reset}>Отменить</button>
            </div>
          ) : (
            byHand && (
              <button className="btn btn-inverse btn-block" disabled={!canPass(lesson, { note })} onClick={() => completeLesson(item, lesson, { note: note.trim() || null })}>
                Отметить пройденным
              </button>
            )
          )}
          {!done && byHand && !lesson.external && !canPass(lesson, { note }) && <p className="t-meta" style={{ marginTop: 8, textAlign: "center" }}>Чтобы отметить, запишите ниже главную мысль, от {NOTE_MIN} знаков</p>}
          {state && !done && <p className="t-meta" style={{ marginTop: 8, textAlign: "center" }}>Начат {formatDate(state.startedAt, true)}</p>}
          {inApp && !done && <p className="t-meta" role="status" style={{ marginTop: 4, textAlign: "center" }}>{skipped ? "Вперёд перемотать нельзя: урок засчитается, когда посмотрите его целиком" : "Урок засчитается сам, когда досмотрите до конца"}</p>}
        </div>

        <section className="panel" style={{ padding: 16, marginTop: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
            <label htmlFor="note" style={{ fontWeight: 600 }}>Главная мысль урока</label>
            <span className="t-meta" style={{ fontSize: 12 }}>{noteSaved ? "Сохранено" : note.trim().length < NOTE_MIN ? `+${points(XP.note)}, от ${NOTE_MIN} знаков` : `+${points(XP.note)}`}</span>
          </div>
          <textarea
            id="note"
            className="note"
            placeholder="Что заберете в работу? Одна-две фразы своими словами."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
          />
        </section>

        {next && (
          <button className="panel" onClick={goNext} style={{ width: "100%", marginTop: 14, padding: 16, display: "flex", alignItems: "center", gap: 14, textAlign: "left" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="t-meta">Дальше: урок {next.position}</span>
              <span className="clamp-2" style={{ display: "block", fontWeight: 600, marginTop: 2 }}>{next.title}</span>
            </span>
            <IconChevron size={20} style={{ color: "var(--faint)" }} />
          </button>
        )}
      </div>
    </div>
  );
}
