"use client";

import { useEffect, useState } from "react";
import type { Lesson } from "@/lib/types";
import { displaySize, fileKind, inTaskOrder, type VisibleTask } from "@/lib/homework";
import { isExtra, isSheet, partName, partsText } from "@/lib/lesson-parts";
import { formatDuration } from "@/lib/gamification";
import { api } from "@/lib/client";
import { useOpenFile } from "./FileView";
import { useTask } from "./Homework";
import { Prose } from "./Prose";
import { IconFile } from "./icons";

// Один файл внутри урока: лист показываем картинкой, чтение видео или аудио
function Part({ part, title, plain }: { part: Lesson; title?: string; plain?: boolean }) {
  const open = useOpenFile();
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

  const name = title ?? partName(part.title), { src, embed } = media, broken = () => { setMedia({}); setFailed(true); };
  return (
    <div className="part">
      <h3>{name}{part.duration ? <small>{formatDuration(part.duration)}</small> : null}</h3>
      {!plain && part.description && <Prose text={part.description} />}
      {part.kind === "text" ? null
        : !id ? <p className="t-meta">{part.kind === "document" ? "Файл" : "Видео"} скоро появится</p>
        : failed ? <button className="btn btn-ghost btn-sm btn-block" onClick={() => setTry(tries + 1)}>Не загрузилось. Попробовать ещё раз</button>
        : embed ? <iframe src={embed} title={name} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
        : !src ? <p className="t-meta" role="status">Загружаем…</p>
        : part.media === "image" ? (
          <button onClick={() => open(src, name, "image")} aria-label={`${name}: открыть крупно`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={name} onError={broken} />
          </button>
        )
        : part.media === "audio" ? <audio src={src} controls preload="none" />
        : part.kind === "video" ? <video src={src} poster={part.thumb || undefined} controls playsInline preload="metadata" onError={broken} />
        : <button className="btn btn-ghost btn-sm btn-block" onClick={() => open(src, name, "pdf")}><IconFile size={18} /> Открыть файл</button>}
    </div>
  );
}

// Вложение из админки: фото, видео и аудио открываются прямо в уроке
function Attachment({ file, title }: { file: VisibleTask["files"][number]; title: string }) {
  const kind = fileKind(file.name), open = useOpenFile();
  return (
    <div className="part">
      <h3>{title}</h3>
      {kind === "image" ? (
        <button onClick={() => open(file.url, title, "image")} aria-label={`${title}: открыть крупно`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={file.url} alt={title} loading="lazy" />
        </button>
      )
        : kind === "video" ? <video src={file.url} controls playsInline preload="metadata" />
        : kind === "audio" ? <audio src={file.url} controls preload="none" />
        : <button className="btn btn-ghost btn-sm btn-block" onClick={() => open(file.url, file.name)}><IconFile size={18} /> Открыть файл, {displaySize(file.size)}</button>}
    </div>
  );
}

// Задание одним разделом: сначала текст, потом листы и файлы подряд
function Task({ tasks, taskId, materials }: { tasks: Lesson[]; taskId?: number | null; materials?: boolean }) {
  const { result, failed, again } = useTask(taskId);
  if (taskId && !result && !failed) return tasks.length ? <section className="panel" style={{ padding: 18, marginTop: 14 }}><p className="t-meta" role="status">{materials ? "Загружаем материалы…" : "Загружаем задание…"}</p></section> : null;
  const files = result?.files ?? [], text = result?.order || materials ? result?.text : result?.text || partsText(tasks);
  const list = inTaskOrder<{ id: string; part?: Lesson; file?: VisibleTask["files"][number] }>(
    [...tasks.map((part) => ({ id: "l" + part.lessonId, part })), ...files.map((file, i) => ({ id: "f" + i, file }))], result?.order);
  if (!text && !list.length && !failed) return null;
  const sheets = list.filter(({ part, file }) => (part ? isSheet(part) : fileKind(file!.name) === "image"));
  const sheet = (x: (typeof list)[number]) => (!materials && sheets.includes(x) ? `Лист ${sheets.indexOf(x) + 1}` : undefined);
  return (
    <>
    {materials && text && (
      <section className="panel" style={{ padding: 18, marginTop: 14 }}>
        <h2 className="t-h2">Комментарий к уроку</h2>
        <div style={{ marginTop: 10 }}><Prose text={text} /></div>
      </section>
    )}
    {(!materials || list.length > 0 || failed) && <section className="panel" style={{ padding: 18, marginTop: 14 }}>
      <h2 className="t-h2">{materials ? "Материалы к уроку" : "Домашнее задание"}</h2>
      {!materials && text && <div style={{ marginTop: 10 }}><Prose text={text} /></div>}
      {list.map((x) => x.part
        ? <Part key={x.id} part={x.part} title={sheet(x)} plain={!materials} />
        : <Attachment key={x.id} file={x.file!} title={sheet(x) ?? x.file!.name.replace(/\.\w+$/, "")} />)}
      {failed && <button className="btn btn-ghost btn-block" style={{ marginTop: 14 }} onClick={again}>{materials ? "Повторить загрузку материалов" : "Повторить загрузку задания"}</button>}
    </section>}
    </>
  );
}

// slides: курс, где задание показываем листами. В остальных курсах комментарий и материалы к уроку
export function LessonParts({ list, taskId, slides }: { list: Lesson[]; taskId?: number | null; slides: boolean }) {
  if (!slides) return <Task key={taskId} tasks={list} taskId={taskId} materials />;
  const extras = list.filter(isExtra);
  return (
    <>
      <Task key={taskId} tasks={list.filter((l) => !isExtra(l))} taskId={taskId} />
      {extras.length > 0 && (
        <section className="panel" style={{ padding: 18, marginTop: 14 }}>
          <h2 className="t-h2">К уроку</h2>
          {extras.map((p) => <Part key={p.key} part={p} />)}
        </section>
      )}
    </>
  );
}
