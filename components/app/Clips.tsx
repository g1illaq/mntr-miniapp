"use client";
import { useRef, useState } from "react";
import { MAX_CLIPS, clipSum, type Clip } from "@/lib/clips";
import { formatDuration } from "@/lib/gamification";
import { displaySize } from "@/lib/homework";
import { fitsUpload, uploadLesson } from "@/lib/lesson-upload";
import type { Lesson } from "@/lib/types";
import { IconFile } from "./icons";
import { m } from "./dawn";

type Entry = Clip & { id: string; keep?: number; local?: File };
export const isVideoFile = (f: File) => f.type.startsWith("video/");

// Длина ролика. 0: браузер не смог его прочитать, значит и участник не посмотрит
const lengthOf = (file: File) => new Promise<number>((resolve) => {
  const v = document.createElement("video"), url = URL.createObjectURL(file);
  const end = (n: number) => { clearTimeout(timer); v.removeAttribute("src"); URL.revokeObjectURL(url); resolve(Number.isFinite(n) ? Math.round(n) : 0); };
  const timer = setTimeout(() => end(0), 20000);
  v.preload = "metadata";
  v.onloadedmetadata = () => end(v.duration);
  v.onerror = () => end(0);
  v.src = url;
});

// Второе и следующие видео урока в редакторе
export function useClips(lesson?: Lesson) {
  const saved: Entry[] = (lesson?.clips || []).map((c, i) => ({ ...c, id: "k" + i, keep: i }));
  const [draft, change] = useState<Entry[] | null>(null), [warning, warn] = useState(""), [reading, read] = useState(false);
  const sent = useRef(new WeakMap<File, string>()), count = useRef(0);
  const list = draft ?? saved;

  const add = async (files: File[]) => {
    warn("");
    if (!files.length || reading) return;
    if (list.length + files.length > MAX_CLIPS) return warn(`В одном уроке может быть до ${MAX_CLIPS + 1} видео.`);
    const bad = files.find((f) => !isVideoFile(f) || !fitsUpload(f));
    if (bad) return warn(`«${bad.name}» не подходит. Здесь только видео, до 64 ГБ каждое. PDF и другие файлы добавьте ниже, в материалы.`);
    read(true);
    const fresh = await Promise.all(files.map(async (local): Promise<Entry> => ({ id: "n" + count.current++, name: local.name, size: local.size, duration: await lengthOf(local), local })));
    read(false);
    const good = fresh.filter((c) => c.duration), broken = fresh.find((c) => !c.duration);
    if (broken) warn(`«${broken.name}» не открывается в браузере. Сохраните это видео в формате MP4 и добавьте снова.`);
    if (good.length) change((now) => [...(now ?? saved), ...good]);
  };
  const move = (i: number, step: number) => {
    const next = [...list];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    change(next);
  };
  const upload = async (file: File, signal: AbortSignal, report: (label: string, pct: number) => void) => {
    const path = sent.current.get(file) ?? (await uploadLesson(file, signal, report));
    sent.current.set(file, path);
    return path;
  };

  const editor = (
    <div className={m("stack")}>
      {list.length > 0 && (
        <div>
          {list.map((c, i) => (
            <div className="task-file" key={c.id}>
              <span className="task-thumb"><IconFile size={20} /></span>
              <span>
                Видео {i + 2}. {c.name}
                <small>{[formatDuration(c.duration), displaySize(c.size), c.local ? "Загрузится при сохранении" : ""].filter(Boolean).join(" · ")}</small>
              </span>
              <button type="button" className="task-move" disabled={!i} aria-label={"Поднять " + c.name} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="task-move" disabled={i === list.length - 1} aria-label={"Опустить " + c.name} onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="mn-delete" aria-label={"Убрать " + c.name} onClick={() => { warn(""); change(list.filter((x) => x !== c)); }}>Убрать</button>
            </div>
          ))}
        </div>
      )}
      {list.length < MAX_CLIPS && (
        <label className="mn-upload" onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
          e.preventDefault();
          if (!e.currentTarget.closest("fieldset:disabled")) void add(Array.from(e.dataTransfer.files));
        }}>
          <b>{reading ? "Читаем видео…" : "＋ Добавить ещё видео"}</b>
          <small>Можно несколько сразу, до 64 ГБ каждое. Урок засчитается, когда участник досмотрит все</small>
          <input type="file" multiple accept="video/*" aria-label="Добавить ещё видео" onChange={(e) => { void add(Array.from(e.target.files || [])); e.target.value = ""; }} />
        </label>
      )}
      {warning && <small role="alert" className={m("err")}>{warning}</small>}
    </div>
  );
  return { list, add, editor, upload, reading, dirty: draft !== null, seconds: clipSum(list), files: list.flatMap((c) => c.local ?? []) };
}
