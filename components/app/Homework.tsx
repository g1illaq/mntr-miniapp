"use client";
import { useEffect, useState, useRef } from "react";
import { api, openLink } from "@/lib/client";
import { type VisibleTask, type Task, MAX_FILES, formats, validFile, displaySize } from "@/lib/homework";
import { uploadLesson } from "@/lib/lesson-upload";
import { Prose } from "./Prose";
import { IconFile } from "./icons";
import { m } from "./dawn";

function useTask(id?: number | null) {
  const [result, setResult] = useState<VisibleTask | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!id) return;
    const ctrl = new AbortController();
    api("/api/community/homework?id=" + id, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ctrl.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [id, attempt]);
  return {
    result,
    failed,
    again: () => {
      fail(false);
      retry(attempt + 1);
    },
  };
}

export function Homework({ id, inline }: { id: number; inline?: boolean }) {
  const { result, failed, again } = useTask(id);
  if (failed)
    return (
      <button className="btn btn-ghost btn-block" style={{ marginTop: 14 }} onClick={again}>
        Повторить загрузку материалов
      </button>
    );
  if (!result || (!result.text && !result.files.length)) return null;
  return (
    <section className={inline ? undefined : "panel"} style={{ padding: inline ? 0 : 18, marginTop: 14, overflowWrap: "anywhere" }}>
      {!inline && <h2 className="t-h2">Домашнее задание</h2>}
      {result.text && (
        <div style={{ marginTop: 10 }}>
          <Prose text={result.text} />
        </div>
      )}
      {result.files.map((file, i) => (
        <button key={i} className="task-file" onClick={() => openLink(new URL(file.url, location.origin).href)}>
          <IconFile size={22} />
          <span>
            {file.name}
            <small className="t-meta" style={{ display: "block" }}>
              {displaySize(file.size)}
            </small>
          </span>
          <b>Открыть</b>
        </button>
      ))}
    </section>
  );
}

type DraftFile = VisibleTask["files"][number] & { local?: File };
type Draft = { text: string; files: DraftFile[] };
const empty: Draft = { text: "", files: [] };
export function useTaskEditor(id?: number | null) {
  const { result, failed, again } = useTask(id);
  const [draft, change] = useState<Draft | null>(null);
  const [warning, warn] = useState("");
  const sent = useRef(new WeakMap<File, string>());
  const [folded, fold] = useState(false);
  const current = draft ?? result ?? empty;
  const active = !folded && (draft !== null || current.text || current.files.length > 0);
  const add = (list: FileList | null) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    if (current.files.length + files.length > MAX_FILES) return warn("Можно прикрепить до " + MAX_FILES + " файлов.");
    const invalid = files.find((f) => !validFile(f));
    if (invalid)
      return warn("Проверьте размер и формат файла «" + invalid.name + "». PDF до 512 МБ, остальные файлы до 50 МБ.");
    const extra = files.map((local) => ({ name: local.name, size: local.size, local, url: "" }));
    warn("");
    change({ ...current, files: [...current.files, ...extra] });
  };
  const remove = () => {
    if (
      (current.text.trim() || current.files.length) &&
      !confirm("Убрать домашнее задание и вложения из этого урока после сохранения?")
    )
      return;
    change(empty);
    fold(true);
    warn("");
  };
  const prepare = async (signal: AbortSignal, progress: (label: string, n: number) => void): Promise<Task | null> => {
    if (!draft) return null;
    const files: Task["files"] = [];
    for (const f of draft.files) {
      let path = f.path;
      if (f.local) {
        path = sent.current.get(f.local);
        if (!path) {
          path = await uploadLesson(f.local, signal, (_, pct) =>
            progress("Вложение " + (files.length + 1) + " из " + draft.files.length, pct),
          );
          sent.current.set(f.local, path);
        }
      }
      if (!path) throw Error("files");
      files.push({ path, name: f.name, size: f.size });
    }
    signal.throwIfAborted();
    return { text: draft.text.trim(), files };
  };
  const editor =
    id && !result ? (
      failed ? (
        <button className={m("pill")} onClick={again}>
          Повторить загрузку задания
        </button>
      ) : (
        <small>Проверяем вложения…</small>
      )
    ) : !active ? (
      <button
        className={m("pill")}
        onClick={() => {
          fold(false);
          change(current);
        }}
      >
        ＋ Добавить домашнее задание
      </button>
    ) : (
      <section className={m("panel stack")}>
        <h2>Домашнее задание</h2>
        <label className={m("f")}>
          Что нужно сделать?
          <textarea
            rows={4}
            maxLength={4000}
            value={current.text}
            placeholder="Например, прочитайте страницы 5–7 и выполните упражнения из файла."
            onChange={(e) => change({ ...current, text: e.target.value })}
          />
        </label>
        {current.files.map((f, i) => (
          <div className="task-file" key={i}>
            <IconFile size={20} />
            <span>
              {f.url ? (
                <a href={f.url} target="_blank" rel="noreferrer">
                  {f.name}
                </a>
              ) : (
                f.name
              )}
              <small>{displaySize(f.size)}</small>
            </span>
            <button
              type="button"
              className={m("pill")}
              aria-label={"Убрать " + f.name}
              onClick={() => {
                warn("");
                change({ ...current, files: current.files.filter((_, k) => i !== k) });
              }}
            >
              Убрать
            </button>
          </div>
        ))}
        {current.files.length < MAX_FILES && (
          <label
            className="mn-upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!e.currentTarget.closest("fieldset:disabled")) add(e.dataTransfer.files);
            }}
          >
            <b>＋ Прикрепить файлы</b>
            <small>PDF до 512 МБ · документы, изображения и ZIP до 50 МБ</small>
            <input
              type="file"
              multiple
              accept={formats}
              aria-label="Прикрепить файлы"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {warning && (
          <small role="alert" className={m("err")}>
            {warning}
          </small>
        )}
        <small>Задание появится под уроком после сохранения. Видео останется на месте.</small>
        <button className={m("link")} type="button" onClick={remove}>
          Убрать домашнее задание
        </button>
      </section>
    );
  return { editor, prepare, dirty: draft !== null };
}
