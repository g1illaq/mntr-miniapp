"use client";
import { useEffect, useState, useRef } from "react";
import { api } from "@/lib/client";
import { useOpenFile } from "./FileView";
import { type VisibleTask, type Task, MAX_FILES, formats, validFile, displaySize, fileKind, inTaskOrder } from "@/lib/homework";
import { isExtra, partsText } from "@/lib/lesson-parts";
import type { Lesson } from "@/lib/types";
import { uploadLesson } from "@/lib/lesson-upload";
import { Prose } from "./Prose";
import { IconFile } from "./icons";
import { m } from "./dawn";

export function useTask(id?: number | null) {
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

export function Homework({ id }: { id: number }) {
  const open = useOpenFile();
  const { result, failed, again } = useTask(id);
  if (failed)
    return (
      <button className="btn btn-ghost btn-block" style={{ marginTop: 14 }} onClick={again}>
        Повторить загрузку материалов
      </button>
    );
  if (!result || (!result.text && !result.files.length)) return null;
  return (
    <section className="panel" style={{ padding: 18, marginTop: 14, overflowWrap: "anywhere" }}>
      <h2 className="t-h2">Домашнее задание</h2>
      {result.text && (
        <div style={{ marginTop: 10 }}>
          <Prose text={result.text} />
        </div>
      )}
      {result.files.map((file, i) => (
        <button key={i} className="task-file" onClick={() => open(file.url, file.name)}>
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

type Entry = { id: string; name: string; image: boolean; size?: number; path?: string; url?: string; local?: File; part?: Lesson };
type Draft = { text: string; list: Entry[]; removed: number[] };

// Маленькая картинка листа, чтобы видеть, что загрузили
function Thumb({ entry: { image, local, url, part } }: { entry: Entry }) {
  const [src, setSrc] = useState("");
  const id = part?.playable ? part.lessonId : null;
  useEffect(() => {
    if (!image) return;
    let live = true;
    const blob = local ? URL.createObjectURL(local) : "";
    if (blob || url) queueMicrotask(() => { if (live) setSrc(blob || url!); });
    else if (id)
      api("/api/community/video?id=" + id)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (live && d?.src) setSrc(d.src); })
        .catch(() => {});
    return () => { live = false; if (blob) URL.revokeObjectURL(blob); };
  }, [image, local, url, id]);
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="task-thumb">{src ? <img src={src} alt="" /> : <IconFile size={20} />}</span>;
}

/*
  parts: файлы урока, которые лежат в программе отдельными строками. Здесь они в одном списке с вложениями.
  open: раздел открыт сразу, без кнопки «Добавить»
  materials: домашнего задания в курсе нет, прикрепляют только PDF и видео
*/
const MATERIALS = ".pdf,.mp4,.mov";
export function useTaskEditor(id?: number | null, parts: Lesson[] = [], open = false, materials = false) {
  const { result, failed, again } = useTask(id);
  const [draft, change] = useState<Draft | null>(null);
  const [warning, warn] = useState("");
  const sent = useRef(new WeakMap<File, string>()), count = useRef(0);
  const [folded, fold] = useState(!open);
  const saved: Draft = {
    text: result?.order || materials ? result?.text ?? "" : result?.text || partsText(parts),
    removed: [],
    list: inTaskOrder(
      [
        ...parts.map((part): Entry => ({ id: "l" + part.lessonId, name: part.title, image: part.media === "image", part })),
        ...(result?.files || []).map((f, i): Entry => ({ ...f, id: "f" + i, image: fileKind(f.name) === "image" })),
      ],
      result?.order,
    ),
  };
  const current = draft ?? saved;
  const active = !folded || current.text !== "" || current.list.length > 0;
  const own = current.list.filter((x) => !x.part).length;
  const add = (picked: FileList | null) => {
    // Слайды выбирают пачкой: «Слайд 2» встаёт раньше, чем «Слайд 10»
    const files = Array.from(picked || []).sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true }));
    if (!files.length) return;
    if (own + files.length > MAX_FILES) return warn("Можно прикрепить до " + MAX_FILES + " файлов.");
    const other = materials && files.find((f) => !/\.(pdf|mp4|mov)$/i.test(f.name));
    if (other) return warn("Сюда можно добавить только PDF и видео. Файл «" + other.name + "» не подходит.");
    const invalid = files.find((f) => !validFile(f));
    if (invalid)
      return warn("Проверьте размер и формат файла «" + invalid.name + "». PDF до 512 МБ, остальные файлы до 50 МБ.");
    const extra = files.map((local): Entry => ({ id: "n" + count.current++, name: local.name, size: local.size, local, image: fileKind(local.name) === "image" }));
    warn("");
    // Картинки держим вместе: новые листы идут сразу за последним, чтение и файлы остаются ниже
    const at = current.list.findLastIndex((x) => x.image) + 1;
    change({ ...current, list: [...current.list.slice(0, at), ...extra.filter((x) => x.image), ...current.list.slice(at), ...extra.filter((x) => !x.image)] });
  };
  const drop = (entry: Entry) => {
    if (!entry.local && !confirm(`Удалить «${entry.name}» из урока? Это произойдёт после сохранения.`)) return;
    warn("");
    change({
      ...current,
      list: current.list.filter((x) => x !== entry),
      removed: entry.part?.lessonId ? [...current.removed, entry.part.lessonId] : current.removed,
    });
  };
  const move = (i: number, step: number) => {
    const list = [...current.list];
    [list[i], list[i + step]] = [list[i + step], list[i]];
    change({ ...current, list });
  };
  const remove = () => {
    if ((current.text.trim() || current.list.length) && !confirm(`Удалить ${materials ? "все материалы" : "всё домашнее задание"} из этого урока? Это произойдёт после сохранения.`)) return;
    const task = current.list.filter((x) => materials || !x.part || !isExtra(x.part)); // иллюстрации к уроку остаются
    change({ text: "", list: current.list.filter((x) => !task.includes(x)), removed: [...current.removed, ...task.flatMap((x) => x.part?.lessonId ?? [])] });
    fold(!open);
    warn("");
  };
  const prepare = async (signal: AbortSignal, progress: (label: string, n: number) => void): Promise<Task | null> => {
    if (!draft) return null;
    const files: Task["files"] = [], order: string[] = [];
    const total = draft.list.filter((x) => x.local).length;
    let n = 0;
    for (const f of draft.list) {
      if (f.part) {
        order.push(f.id);
        continue;
      }
      let path = f.path;
      if (f.local) {
        n++;
        path = sent.current.get(f.local);
        if (!path) {
          path = await uploadLesson(f.local, signal, (_, pct) => progress("Файл " + n + " из " + total, pct));
          sent.current.set(f.local, path);
        }
      }
      if (!path) throw Error("files");
      order.push("f" + files.length);
      files.push({ path, name: f.name, size: f.size! });
    }
    signal.throwIfAborted();
    return { text: draft.text.trim(), files, order };
  };
  const editor =
    id && !result ? (
      failed ? (
        <button className={m("pill")} onClick={again}>
          {materials ? "Повторить загрузку материалов" : "Повторить загрузку задания"}
        </button>
      ) : (
        <small>Проверяем вложения…</small>
      )
    ) : !active ? (
      <button type="button" className={m("pill")} onClick={() => fold(false)}>
        ＋ Добавить домашнее задание
      </button>
    ) : (
      <section className={m("panel stack")} id="homework">
        <h2>{materials ? "Материалы к уроку" : "Домашнее задание"}</h2>
        {(!materials || current.text) && <label className={m("f")}>
          {materials ? "Пояснение к материалам" : "Что нужно сделать"}
          <textarea
            rows={4}
            maxLength={4000}
            value={current.text}
            placeholder="Коротко, например: прочитать слова, страницы 12–13"
            onChange={(e) => change({ ...current, text: e.target.value })}
          />
        </label>}
        {current.list.length > 0 && (
          <div>
            {current.list.map((f, i) => (
              <div className="task-file" key={f.id}>
                <Thumb entry={f} />
                <span>
                  {f.name}
                  <small>{[!materials && f.part && isExtra(f.part) ? "Участник видит в разделе «К уроку»" : "", f.local ? "Загрузится при сохранении" : "", f.size ? displaySize(f.size) : ""].filter(Boolean).join(" · ")}</small>
                </span>
                <button type="button" className="task-move" disabled={!i} aria-label={"Поднять " + f.name} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="task-move" disabled={i === current.list.length - 1} aria-label={"Опустить " + f.name} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="mn-delete" aria-label={"Удалить " + f.name} onClick={() => drop(f)}>Удалить</button>
              </div>
            ))}
          </div>
        )}
        {own < MAX_FILES && (
          <label
            className="mn-upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!e.currentTarget.closest("fieldset:disabled")) add(e.dataTransfer.files);
            }}
          >
            <b>{materials ? "＋ Добавить PDF или видео" : "＋ Добавить слайды или файлы"}</b>
            <small>Можно выбрать сразу несколько. {materials ? "PDF до 512 МБ, видео до 50 МБ" : "Фото, видео, аудио и документы до 50 МБ, PDF до 512 МБ"}</small>
            <input
              type="file"
              multiple
              accept={materials ? MATERIALS : formats}
              aria-label={materials ? "Добавить PDF или видео" : "Добавить слайды или файлы"}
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
        <small>Участник увидит {materials ? "материалы" : "задание"} под видео в этом же порядке, когда вы сохраните урок.</small>
        {(current.text || current.list.length > 0) && (
          <button className="mn-delete" type="button" onClick={remove}>
            {materials ? "Удалить все материалы" : "Удалить всё задание"}
          </button>
        )}
      </section>
    );
  return { editor, prepare, dirty: draft !== null, removed: draft?.removed ?? [] };
}
