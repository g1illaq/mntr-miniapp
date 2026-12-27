"use client";

import { useEffect, useState } from "react";
import type { Lesson } from "@/lib/types";
import { isExtra, partName } from "@/lib/lesson-parts";
import { formatDuration } from "@/lib/gamification";
import { api, openLink } from "@/lib/client";
import { Homework } from "./Homework";
import { Prose } from "./Prose";
import { IconFile } from "./icons";

const full = (src: string) => openLink(new URL(src, location.origin).href);

// Один файл внутри урока: лист показываем картинкой, чтение видео или аудио
function Part({ part }: { part: Lesson }) {
  const [media, setMedia] = useState<{ src?: string; embed?: string }>({});
  const [failed, setFailed] = useState(false), [tries, setTry] = useState(0);
  const id = part.playable ? part.lessonId : null;
  useEffect(() => {
    if (!id) return;
    let live = true;
    api(`/api/community/video?id=${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (live) { setFailed(false); setMedia(d); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [id, tries]);

  const name = partName(part.title), { src, embed } = media, broken = () => { setMedia({}); setFailed(true); };
  return (
    <div className="part">
      <h3>{name}{part.duration ? <small>{formatDuration(part.duration)}</small> : null}</h3>
      {part.description && <Prose text={part.description} />}
      {part.kind === "text" ? null
        : !id ? <p className="t-meta">{part.kind === "document" ? "Файл" : "Видео"} скоро появится</p>
        : failed ? <button className="btn btn-ghost btn-sm btn-block" onClick={() => setTry(tries + 1)}>Не загрузилось. Попробовать ещё раз</button>
        : embed ? <iframe src={embed} title={name} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
        : !src ? <p className="t-meta" role="status">Загружаем…</p>
        : part.media === "image" ? (
          <button onClick={() => full(src)} aria-label={`${name}: открыть крупно`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={name} onError={broken} />
          </button>
        )
        : part.media === "audio" ? <audio src={src} controls preload="none" />
        : part.kind === "video" ? <video src={src} poster={part.thumb || undefined} controls playsInline preload="metadata" onError={broken} />
        : <button className="btn btn-ghost btn-sm btn-block" onClick={() => full(src)}><IconFile size={18} /> Открыть файл</button>}
    </div>
  );
}

export function LessonParts({ list, taskId }: { list: Lesson[]; taskId?: number | null }) {
  const extras = list.filter(isExtra);
  const tasks = list.filter((l) => !isExtra(l));
  const task = taskId ? <Homework key={taskId} id={taskId} inline={tasks.length > 0} /> : null;
  return (
    <>
      {extras.length > 0 && (
        <section className="panel" style={{ padding: 18, marginTop: 14 }}>
          <h2 className="t-h2">К уроку</h2>
          {extras.map((p) => <Part key={p.key} part={p} />)}
        </section>
      )}
      {tasks.length > 0 ? (
        <section className="panel" style={{ padding: 18, marginTop: 14 }}>
          <h2 className="t-h2">Домашнее задание</h2>
          {task}
          {tasks.map((p) => <Part key={p.key} part={p} />)}
        </section>
      ) : task}
    </>
  );
}
