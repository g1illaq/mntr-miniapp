"use client";
import { useEffect, useState, useRef } from "react";
import { ask } from "@/lib/ask";
import { api } from "@/lib/client";
import { type VisibleTask, type Task, MAX_FILES, formats, validFile, displaySize, fileKind, inTaskOrder } from "@/lib/homework";
import { isExtra, partsText } from "@/lib/lesson-parts";
import type { Lesson } from "@/lib/types";
import { uploadLesson } from "@/lib/lesson-upload";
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
  materials: вместо домашнего задания комментарий и материалы к уроку. strict: прикрепляют только PDF и видео
*/
const STRICT = ".pdf,.mp4,.mov";
export function useTaskEditor(id?: number | null, parts: Lesson[] = [], { materials = false, strict = false } = {}) {
  const { result, failed, again } = useTask(id);
  const [draft, change] = useState<Draft | null>(null);
  const [warning, warn] = useState("");
  const sent = useRef(new WeakMap<File, string>()), count = useRef(0);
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
  const own = current.list.filter((x) => !x.part).length;
  const add = (picked: FileList | null) => {
    // Слайды выбирают пачкой: «Слайд 2» встаёт раньше, чем «Слайд 10»
    const files = Array.from(picked || []).sort((a, b) => a.name.localeCompare(b.name, "ru", { numeric: true }));
    if (!files.length) return;
    if (own + files.length > MAX_FILES) return warn("Можно прикрепить до " + MAX_FILES + " файлов.");
    const other = strict && files.find((f) => !/\.(pdf|mp4|mov)$/i.test(f.name));
    if (other) return warn("Сюда можно добавить только PDF и видео. Файл «" + other.name + "» не подходит.");
    const invalid = files.find((f) => !validFile(f));
    if (invalid)
      return warn("Проверьте размер и формат файла «" + invalid.name + "». PDF до 512 МБ, остальные файлы до 50 МБ. Большое видео добавьте выше, кнопкой «Добавить ещё видео».");
    const extra = files.map((local): Entry => ({ id: "n" + count.current++, name: local.name, size: local.size, local, image: fileKind(local.name) === "image" }));
    warn("");
    // Картинки держим вместе: новые листы идут сразу за последним, чтение и файлы остаются ниже
    const at = current.list.findLastIndex((x) => x.image) + 1;
    change({ ...current, list: [...current.list.slice(0, at), ...extra.filter((x) => x.image), ...current.list.slice(at), ...extra.filter((x) => !x.image)] });
  };
  const drop = async (entry: Entry) => {
    if (!entry.local && !(await ask(`Удалить «${entry.name}» из урока?`, "Файл исчезнет, когда вы нажмёте «Сохранить»."))) return;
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
  const remove = async () => {
    if ((current.text.trim() || current.list.length) && !(await ask(`Удалить ${materials ? "комментарий и все материалы" : "всё домашнее задание"} из этого урока?`, "Это произойдёт, когда вы нажмёте «Сохранить»."))) return;
    const task = current.list.filter((x) => materials || !x.part || !isExtra(x.part)); // иллюстрации к уроку остаются
    change({ text: "", list: current.list.filter((x) => !task.includes(x)), removed: [...current.removed, ...task.flatMap((x) => x.part?.lessonId ?? [])] });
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
  const pick = strict ? "Добавить PDF или видео" : materials ? "Добавить файлы" : "Добавить слайды или файлы";
  const editor =
    id && !result ? (
      failed ? (
        <button className={m("pill")} onClick={again}>
          {materials ? "Повторить загрузку материалов" : "Повторить загрузку задания"}
        </button>
      ) : (
        <small>Проверяем вложения…</small>
      )
    ) : (
      <section className={m("panel stack")} id="homework">
        {!materials && <h2>Домашнее задание</h2>}
        <label className={m("f")}>
          {materials ? "Комментарий к уроку" : "Что нужно сделать"}
          <textarea
            rows={4}
            maxLength={4000}
            value={current.text}
            placeholder={materials ? "Что важно знать участнику, ссылки и пояснения" : "Коротко, например: прочитать слова, страницы 12–13"}
            onChange={(e) => change({ ...current, text: e.target.value })}
          />
        </label>
        {materials && <h2>Материалы к уроку</h2>}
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
            <b>＋ {pick}</b>
            <small>Можно выбрать сразу несколько. {strict ? "PDF до 512 МБ, видео до 50 МБ" : "Фото, видео, аудио и документы до 50 МБ, PDF до 512 МБ"}</small>
            <input
              type="file"
              multiple
              accept={strict ? STRICT : formats}
              aria-label={pick}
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
        <small>Участник увидит {materials ? "комментарий и материалы" : "задание"} под видео в этом же порядке, когда вы сохраните урок.</small>
        {(current.text || current.list.length > 0) && (
          <button className="mn-delete" type="button" onClick={remove}>
            {materials ? "Удалить комментарий и материалы" : "Удалить всё задание"}
          </button>
        )}
      </section>
    );
  return { editor, prepare, dirty: draft !== null, removed: draft?.removed ?? [] };
}
