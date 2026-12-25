"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatDuration, XP } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Cover } from "./Cover";
import { TopBar } from "./ItemView";
import { IconCheck, IconChevron, IconFile, IconPlay, IconTelegram } from "./icons";

const SPEEDS = [1, 1.25, 1.5, 2];

export function LessonView({ id, lessonKey }: { id: number; lessonKey: string }) {
  const { items, progress, completeLesson, resetLesson, touchLesson, watchInTelegram, openLesson, push, pop, depth } = useApp();
  const item = items.find((i) => i.id === id);
  const lesson = item?.lessons.find((l) => l.key === lessonKey);
  const state = lesson ? progress.lessons[lesson.key] : undefined;

  const video = useRef<HTMLVideoElement>(null);
  const lastSync = useRef(0);
  const [speed, setSpeed] = useState(1);
  const [videoFailed, setVideoFailed] = useState(false);
  const [note, setNote] = useState(state?.note || "");
  const [noteSaved, setNoteSaved] = useState(false);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed]);

  if (!item || !lesson) return null;
  const idx = item.lessons.findIndex((l) => l.key === lesson.key);
  const next = item.lessons[idx + 1] || null;
  const done = state?.status === "completed";
  const inApp = lesson.playable && lesson.lessonId && !videoFailed;
  const single = item.lessons.length === 1;
  const ownThumb = !!lesson.thumb && lesson.thumb !== item.cover;

  const onTime = () => {
    const v = video.current;
    if (!v || !v.duration) return;
    // Досмотрели 90% — засчитываем урок сами
    if (!done && v.currentTime / v.duration >= 0.9) completeLesson(item, lesson);
    if (Date.now() - lastSync.current > 15000) {
      lastSync.current = Date.now();
      touchLesson(lesson, { positionSec: v.currentTime });
    }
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

  const goNext = () => {
    if (!next) return;
    pop();
    openLesson(item, next);
  };

  return (
    <div className="push">
      <TopBar item={single ? item : undefined} />
      <div style={{ padding: "0 16px 48px" }}>
        <div style={{ borderRadius: 22, overflow: "hidden", background: "#000", aspectRatio: "16 / 9", position: "relative" }}>
          {inApp ? (
            <video
              ref={video}
              src={`/api/media/${lesson.lessonId}`}
              poster={lesson.thumb || undefined}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={onTime}
              onLoadedMetadata={onMeta}
              onError={() => setVideoFailed(true)}
              style={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }}
            />
          ) : (
            <button onClick={() => watchInTelegram(item, lesson)} style={{ display: "block", width: "100%", height: "100%", position: "relative" }} aria-label="Смотреть в Telegram">
              {ownThumb ? (
                <>
                  <Cover src={lesson.thumb} title={item.title} radius={0} />
                  <span style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 40%, rgba(0,0,0,.6))" }} />
                </>
              ) : (
                // Своей превьюшки нет — фирменный постер урока
                <span className="cover-gen" style={{ textAlign: "left", padding: "18px 20px 44px" }}>
                  <span style={{ fontSize: 13, fontWeight: 600, paddingRight: 64, color: "rgba(244,245,247,.8)" }}>
                    {lesson.module || item.title}
                  </span>
                  <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
                    <span style={{ minWidth: 0 }}>
                      <span className="t-num" style={{ display: "block", fontSize: 44, fontWeight: 300, letterSpacing: "-0.05em", lineHeight: 1, color: "#fff" }}>
                        {String(lesson.position).padStart(2, "0")}
                      </span>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600, marginTop: 6, color: "rgba(244,245,247,.7)" }}>урок из {item.lessons.length}</span>
                    </span>
                  </span>
                </span>
              )}
              <span style={{ position: "absolute", right: 16, top: 16 }}>
                <span style={{ width: 52, height: 52, borderRadius: 26, background: "rgba(244,245,247,.95)", color: "#0b1430", display: "grid", placeItems: "center" }}>
                  {lesson.kind === "document" ? <IconFile size={22} /> : <IconPlay size={24} />}
                </span>
              </span>
              <span style={{ position: "absolute", left: 14, bottom: 12, color: "#fff", fontSize: 13, fontWeight: 600, display: "flex", gap: 6, alignItems: "center" }}>
                <IconTelegram size={16} /> {lesson.kind === "document" ? "Открыть файл в Telegram" : "Смотреть в Telegram"}
              </span>
            </button>
          )}
        </div>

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
        {(lesson.description || (single && item.subtitle)) && <p className="t-body" style={{ marginTop: 10, whiteSpace: "pre-line" }}>{lesson.description || item.subtitle}</p>}

        <div style={{ marginTop: 22 }}>
          {done ? (
            <div className="panel" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
              <span className="node" data-s="completed"><IconCheck size={12} /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 600 }}>Урок пройден</span>
                <span className="t-meta">{state?.completedAt ? formatDate(state.completedAt, true) : ""}</span>
              </span>
              <button className="t-meta" onClick={() => resetLesson(lesson)}>Отменить</button>
            </div>
          ) : (
            <button className="btn btn-inverse btn-block" onClick={() => completeLesson(item, lesson)}>
              Отметить пройденным
            </button>
          )}
          {state && !done && <p className="t-meta" style={{ marginTop: 8, textAlign: "center" }}>Начат {formatDate(state.startedAt, true)}{inApp ? ". Засчитается сам, когда досмотрите до конца" : ""}</p>}
        </div>

        <section className="panel" style={{ padding: 16, marginTop: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
            <label htmlFor="note" style={{ fontWeight: 600 }}>Главная мысль урока</label>
            <span className="t-meta" style={{ fontSize: 12 }}>{noteSaved ? "Сохранено" : `+${XP.note} XP`}</span>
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
