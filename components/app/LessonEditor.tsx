"use client";
import { useEffect, useRef, useState } from "react";
import type { Lesson, LibraryItem } from "@/lib/types";
import { splitChapters, embedAt } from "@/lib/watch";
import { api, tgApp } from "@/lib/client";
import { ask } from "@/lib/ask";
import { adminCall, adminRetry, fitsUpload, forgetFiles, hideLesson, setUploading, uploadType } from "@/lib/lesson-upload";
import { useApp } from "./ctx";
import { Ico, m } from "./dawn";
import { isVideoFile, useClips } from "./Clips";
import { clipSum } from "@/lib/clips";
import { useTaskEditor } from "./Homework";
import { splitsHomework, videoAndPdf } from "@/lib/lesson-parts";
import { Prose } from "./Prose";

const messages: Record<string, string> = {
  size: "Видео до 64 ГБ, PDF до 512 МБ, остальные файлы до 50 МБ. Проверьте, что файл не пустой.",
  storage:
    "Хранилище не приняло файл. Проверьте свободное место и соединение. Загрузку большого файла можно продолжить с места остановки.",
  incomplete: "Загружены не все части. Выберите этот же файл и продолжите.",
  link: "Проверьте ссылку на YouTube, VK Видео, Rutube или Kinescope.",
  auth: "Вход в админку закончился. Откройте её в новой вкладке, войдите и нажмите здесь «Продолжить». Загруженное сохранится.",
  lost: "Связь прервалась. Нажмите «Продолжить»: то, что уже загружено, второй раз не загружается.",
  admin: "Доступно только редактору.",
  lesson: "Проверьте название и содержание урока.",
};
const readyForPreview = (lesson: Lesson) => lesson.playable || lesson.kind === "text";
type Mode = "file" | "link" | "text" | "plan";
type Props = { item: LibraryItem; lesson?: Lesson; name?: string; onDone: () => void };
type Media = { src?: string; embed?: string };

export function LessonEditor({ item, lesson, name = "", onDone }: Props) {
  const canAttach = !lesson?.parent && !/^домашнее задание/i.test(name);
  const parts = lesson ? item.lessons.filter((p) => p.parent === lesson.key) : [];
  const slides = splitsHomework(item.messageId); // здесь у каждого урока есть домашнее задание
  const materials = !slides, strict = videoAndPdf(item.topic); // strict: только видео и PDF
  const homework = useTaskEditor(canAttach ? lesson?.lessonId : null, parts, { materials, strict });
  const [savedId, setSavedId] = useState<number | null>(null);
  const { items, reload } = useApp();
  const [title, setTitle] = useState(lesson?.title || name);
  const [description, setDescription] = useState(lesson?.description || "");
  const [date, setDate] = useState(lesson?.releaseOn || "");
  const [mode, setMode] = useState<Mode>(
    lesson?.releaseOn && !readyForPreview(lesson)
      ? "plan"
      : lesson?.kind === "text"
        ? "text"
        : lesson?.external
          ? "link"
          : "file",
  );
  const [url, setUrl] = useState(""),
    [file, setFile] = useState<File | null>(null);
  const [media, setMedia] = useState<Media>({}),
    [error, setError] = useState("");
  const [transfer, setTransfer] = useState(""),
    [busy, setBusy] = useState(""),
    [percent, setPercent] = useState(0);
  const clips = useClips(lesson);
  const firstLength = Math.max(0, (lesson?.duration || 0) - clipSum(lesson?.clips)); // длина первого видео без остальных
  const [minutes, setMinutes] = useState(firstLength ? String(Math.ceil(firstLength / 60)) : "");
  const player = useRef<HTMLVideoElement>(null),
    controller = useRef<AbortController | null>(null);
  const ready = !!lesson && (lesson.playable || lesson.kind === "text");
  const chapters = splitChapters(description);
  const current = lesson?.playable && !file && !url.trim() && (mode === "link" || mode === "file");
  const source = mode === "file" ? file : null;
  const isDocument = source ? !source.type.startsWith("video/") : current && lesson?.kind === "document";
  const several = canAttach && mode === "file" && !isDocument && !!(source || (current && !lesson?.external)); // к видеофайлу можно добавить ещё
  const external = mode === "link" ? url.trim() : "";
  const canSave =
    title.trim() && (mode === "text" ? description.trim() : mode === "plan" || current || source || external);
  useEffect(() => {
    const abort = new AbortController();
    const blob =
      source && (source.type.startsWith("video/") || uploadType(source) === "application/pdf")
        ? URL.createObjectURL(source)
        : "";
    if (current) {
      api("/api/community/video?id=" + lesson!.lessonId, { signal: abort.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => {
          if (!abort.signal.aborted) setMedia(d);
        })
        .catch(() => {
          if (!abort.signal.aborted) setError("Не удалось открыть предпросмотр.");
        });
    } else if (blob) {
      queueMicrotask(() => {
        if (!abort.signal.aborted) setMedia({ src: blob });
      });
    }
    return () => {
      abort.abort();
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [source, current, lesson]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const tg = tgApp();
    window.addEventListener("beforeunload", warn);
    setUploading(true);
    try { tg?.enableClosingConfirmation?.(); } catch {}
    return () => {
      window.removeEventListener("beforeunload", warn);
      setUploading(false);
      try { tg?.disableClosingConfirmation?.(); } catch {}
    };
  }, [busy]);
  // Файл, брошенный мимо рамки, браузер открывает вместо админки
  useEffect(() => {
    const stay = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stay);
    window.addEventListener("drop", stay);
    return () => {
      window.removeEventListener("dragover", stay);
      window.removeEventListener("drop", stay);
    };
  }, []);
  const choose = (picked?: FileList | null) => {
    // Несколько видео сразу: первое по имени становится главным, остальные встают за ним
    const [f, ...rest] = Array.from(picked || []).sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true }));
    if (!f) return;
    if (rest.length && (!canAttach || ![f, ...rest].every(isVideoFile))) return setError("Сразу несколько файлов можно выбрать, только если все они видео. PDF добавьте ниже, в материалы.");
    if (strict && !f.type.startsWith("video/") && uploadType(f) !== "application/pdf") return setError("В этом курсе можно загрузить только видео или PDF.");
    if (!fitsUpload(f)) {
      setError(messages.size);
      setFile(null);
      setMedia({});
      return;
    }
    setError("");
    setMedia({});
    setFile(f);
    setMinutes("");
    void clips.add(rest);
    if (!title.trim()) setTitle(f.name.replace(/\.\w+$/, "").slice(0, 120));
  };
  const submit = async (operation: "save" | "hide" | "move") => {
    if (busy) return;
    if (operation === "hide" && !(await ask(`Удалить ${lesson?.parent ? "файл" : "урок"} «${lesson?.title}»?`, `${parts.length ? `Вместе с ним исчезнут файлы внутри: ${parts.length}. ` : ""}Вернуть можно в разделе «Удалённые».`))) return;
    if (operation === "move" && !(await ask("Перенести урок в выбранный курс?", "Файлы, задание и отметки участников переедут вместе с ним. Сначала сохраните изменения урока.", "Перенести")))
      return;
    // Без длины первого видео нельзя понять, где на общей дорожке начинается второе
    if (operation === "save" && several && clips.list.length && !Number(minutes)) return setError("Укажите длительность видео 1 в минутах: браузер не смог определить её сам.");
    const abort = new AbortController();
    controller.current = abort;
    setBusy("Сохранение");
    setError("");
    setPercent(0);
    try {
      const task =
        operation === "save"
          ? await homework.prepare(abort.signal, (label, pct) => {
              setBusy(label);
              setPercent(pct);
            })
          : null;
      setBusy("Сохранение");
      let id = savedId || lesson?.lessonId;
      const save = async (action: string, payload: Record<string, unknown>) => {
        // Новый урок не повторяем сами: если потерялся только ответ, получилось бы два урока
        const result = await (payload.id ? adminRetry : adminCall)<{ id?: number }>(action, payload);
        id = result.id || id;
      };
      const target = {
        id: lesson?.lessonId,
        post: item.messageId,
        position: lesson ? Number(lesson.key.split(":")[1]) : (item.slots ?? item.lessons.length) + 1,
        title,
        description,
        release: mode === "plan" || (!ready && !source && !external && mode !== "text") ? date : lesson?.releaseOn || "", // дата остаётся в календаре и после выхода
        duration:
          mode === "text"
            ? null
            : minutes
              ? Number(minutes) === Math.ceil(firstLength / 60) && !source
                ? firstLength
                : Number(minutes) * 60
              : null,
      };
      const total = 1 + clips.files.length, uploaded = new Map<File, string>();
      const send = async (f: File, n: number) => {
        const path = await clips.upload(f, abort.signal, (label, pct) => {
          setBusy(total > 1 ? `Видео ${n} из ${total}. ${label}` : label);
          setPercent(pct);
        });
        abort.signal.throwIfAborted();
        uploaded.set(f, path);
        return path;
      };
      // Остальные видео: сохранённые называем по номеру, новые загружаем. Длина урока это сумма всех
      const withClips = async (length: number | null | undefined) => {
        if (!several) return { duration: length, ...(lesson?.clips?.length ? { clips: [] } : {}) };
        for (const [i, f] of clips.files.entries()) await send(f, i + 2);
        setBusy("Сохранение");
        return {
          duration: length || clips.seconds ? (length || 0) + clips.seconds : length,
          ...(clips.dirty ? { clips: clips.list.map((c) => (c.local ? { path: uploaded.get(c.local), name: c.name, size: c.size, duration: c.duration, type: c.local.type } : { keep: c.keep })) } : {}),
        };
      };
      if (operation === "hide") await hideLesson(lesson!);
      else if (operation === "move") await adminRetry("lesson.move", { moves: [{ id: lesson?.lessonId, post: Number(transfer) }] });
      else if (!savedId && source) {
        const length = player.current?.duration;
        const path = await send(source, 1);
        const more = await withClips(length && Number.isFinite(length) ? Math.round(length) : target.duration);
        setBusy("Сохранение");
        await save("lesson.save", {
          ...target,
          path,
          size: source.size,
          type: uploadType(source),
          name: source.name,
          ...more,
        });
        forgetFiles([...uploaded.values()]);
      } else if (!savedId && external) {
        const url = /^[\w-]{8,40}$/.test(external) ? "https://kinescope.io/" + external : external;
        await save("lesson.save", { ...target, url, ...(await withClips(target.duration)) });
      } else if (!savedId) {
        const { post, position, ...details } = target;
        const data = lesson?.lessonId ? details : { ...details, post, position };
        await save(lesson?.lessonId ? "lesson.update" : "lesson.plan", {
          ...data,
          ...(await withClips(target.duration)),
          ...(mode === "text" ? { kind: "text" } : {}),
        });
        forgetFiles([...uploaded.values()]);
      }
      if (task) {
        if (!id) throw Error("lesson");
        setSavedId(id);
        const r = await api("/api/community/homework?id=" + id, { method: "POST", body: JSON.stringify(task) }).catch(
          () => null,
        );
        if (!r?.ok) {
          setError(materials ? "Урок сохранён. Материалы не сохранились. Повторите сохранение материалов." : "Урок сохранён. Домашнее задание не сохранилось. Повторите сохранение задания.");
          return;
        }
        forgetFiles(task.files.map((f) => f.path));
        for (const old of homework.removed) await adminCall("lesson.update", { id: old, hidden: true });
      }
      await reload();
      onDone();
    } catch (e) {
      setError(
        abort.signal.aborted
          ? "Загрузка на паузе. Нажмите «Продолжить» или выберите те же файлы позже."
          : messages[(e as Error).message] || "Не удалось сохранить. Проверьте соединение и повторите.",
      );
    } finally {
      setBusy("");
    }
  };
  const seek = (at: number) => {
    if (media.embed) setMedia({ embed: embedAt(media.embed, at) });
    if (player.current) {
      player.current.currentTime = at;
      void player.current.play().catch(() => {});
    }
  };
  const options: [Mode, string][] = [
    ["file", "Файл"],
    ["link", "Ссылка"],
  ];
  if (!lesson?.playable && (!strict || lesson?.kind === "text")) options.push(["text", "Текст"]);
  if (!ready) options.push(["plan", "План"]);
  return (
    <div className="lesson-editor">
      <fieldset disabled={!!busy || !!savedId} className={m("stack")}>
        <section className={m("panel stack")}>
          <label className={m("f")}>
            {isDocument ? "Название материала" : "Название урока"}
            <input
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например, Первые шаги"
            />
          </label>
          <div className={m("chips")}>
            {options.map(([k, label]) => (
              <button
                type="button"
                className={m("pill")}
                key={k}
                aria-pressed={mode === k}
                onClick={() => {
                  if (mode === k) return;
                  setMode(k);
                  if (!current) setMedia({});
                  setError("");
                  setFile(null);
                  setUrl("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === "file" && (
            <label
              className="mn-upload"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) choose(e.dataTransfer.files);
              }}
            >
              <Ico n="add" />
              <b>{file ? (clips.list.length ? "Видео 1. " : "") + file.name : current ? (clips.list.length ? "Заменить видео 1" : "Выбрать замену") : "Выбрать или перетащить файл"}</b>
              <small>
                {file
                  ? (file.size / 1048576).toFixed(1) + " МБ"
                  : "Видео до 64 ГБ · PDF до 512 МБ" + (strict ? "" : " · другие файлы до 50 МБ")}
              </small>
              <input
                type="file"
                multiple={canAttach}
                accept={strict ? "video/*,.mkv,.pdf" : undefined}
                aria-label="Выбрать файл"
                onChange={(e) => {
                  choose(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          {several && clips.editor}
          {mode === "link" && (
            <label className={m("f")}>
              Ссылка на запись или ID Kinescope
              <input
                value={url}
                onChange={(e) => {
                  setMedia({});
                  setUrl(e.target.value);
                }}
                placeholder="https://…"
              />
              <small>YouTube, VK Видео, Rutube, Kinescope</small>
            </label>
          )}
          {mode === "plan" && (
            <label className={m("f")}>
              Планируемая дата выхода
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <small>Дата появится в календаре. Сам урок откроется после добавления записи или текста.</small>
            </label>
          )}
          {mode === "text" && <small>Участники сразу увидят текст без видеоплеера.</small>}
          {current && <small>Материал уже добавлен. При сохранении без замены он останется на месте.</small>}
          {mode !== "text" && !isDocument && (
            <label className={m("f")}>
              {several && clips.list.length ? "Длительность видео 1, мин" : "Длительность, мин"}
              <input
                type="number"
                min={0}
                max={1440}
                inputMode="numeric"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                placeholder="Определится по видео"
              />
            </label>
          )}
        </section>
        {canAttach && homework.editor}
        <section className={m("panel stack")}>
          <label className={m("f")}>
            {mode === "text" ? "Текст урока" : isDocument ? "Описание материала" : "Что будет в уроке и таймкоды"}
            <textarea
              rows={7}
              value={description}
              maxLength={8000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isDocument
                  ? "Что внутри и как пользоваться материалом"
                  : "Коротко о содержании урока\n\n00:00 Вступление\n02:05 История денег"
              }
            />
          </label>
          <small>
            {description.length} / 8000{!isDocument && ` · Таймкодов найдено ${chapters.chapters.length}`}
          </small>
        </section>
        <section className={m("panel stack")}>
          <h2>Предпросмотр</h2>
          <b>{title || "Название урока"}</b>
          {media.src && isDocument ? (
            <a href={media.src} target="_blank" rel="noreferrer">
              Открыть файл
            </a>
          ) : media.src ? (
            <video
              ref={player}
              src={media.src}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                const s = e.currentTarget.duration;
                if (source && Number.isFinite(s)) setMinutes(String(Math.ceil(s / 60)));
              }}
            />
          ) : media.embed ? (
            <iframe title="Запись" src={media.embed} allowFullScreen />
          ) : external ? (
            <small>Плеер по ссылке станет доступен после сохранения.</small>
          ) : null}
          <Prose text={isDocument ? description : chapters.text} />
          {!isDocument &&
            chapters.chapters.map((c, i) => (
              <button
                key={i}
                className={m("item")}
                disabled={!media.embed && (!media.src || isDocument)}
                onClick={() => seek(c.at)}
              >
                <b>{c.label}</b>
                <span style={{ flex: 1 }}>{c.title}</span>
              </button>
            ))}
        </section>
        {lesson?.lessonId && (
          <details className={m("panel")}>
            <summary>Перенести в другой курс</summary>
            <label className={m("f")}>
              Куда перенести
              <select value={transfer} onChange={(e) => setTransfer(e.target.value)}>
                <option value="">Выберите курс</option>
                {items
                  .filter((i) => i.id !== item.id)
                  .map((i) => (
                    <option key={i.id} value={i.messageId}>
                      {i.title}
                    </option>
                  ))}
              </select>
            </label>
            {transfer && (
              <button className={m("pill")} onClick={() => submit("move")}>
                Перенести
              </button>
            )}
          </details>
        )}
        {lesson && (
          <button type="button" className="mn-delete" onClick={() => submit("hide")}>
            {lesson.parent ? "Удалить файл" : "Удалить урок"}
          </button>
        )}
      </fieldset>
      <div className="mn-save">
        {error && (
          <small className={m("err")} role="alert">
            {error}
          </small>
        )}
        {busy && busy !== "Сохранение" && (
          <div className={m("bar")}>
            <progress value={percent} max={100} />
            <button className={m("pill")} onClick={() => controller.current?.abort()}>
              Пауза
            </button>
          </div>
        )}
        <div className={m("btns")}>
          <button
            className={m("pill")}
            disabled={!!busy}
            onClick={async () => {
              if (await ask("Закрыть без сохранения?", "Несохранённые изменения пропадут.", "Закрыть")) {
                if (savedId) void reload();
                onDone();
              }
            }}
          >
            Назад
          </button>
          <button className={m("main")} disabled={!!busy || !canSave || clips.reading} onClick={() => submit("save")}>
            {busy
              ? busy === "Сохранение"
                ? "Сохраняем…"
                : busy + " " + percent + "%"
              : savedId
                ? materials ? "Повторить сохранение материалов" : "Повторить сохранение задания"
                : error && (source || homework.dirty || clips.files.length)
                  ? "Продолжить"
                  : source || clips.files.length
                    ? "Загрузить и сохранить"
                    : mode === "plan"
                      ? "Запланировать"
                      : "Сохранить"}
          </button>
        </div>
      </div>
    </div>
  );
}
