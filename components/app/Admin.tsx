"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { TOPICS, type Topic } from "@/lib/community";
import type { Lesson, LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { pendingLesson } from "./LessonView";

const ERRORS: Record<string, string> = {
  auth: "Откройте приложение из бота заново",
  admin: "Управлять материалами может только команда",
  size: "Файл больше 50 МБ. Загрузите видео на YouTube, VK Видео, Rutube или Kinescope и вставьте ссылку",
  link: "Эту ссылку не узнаём. Подойдут YouTube, VK Видео, Rutube и Kinescope",
  fields: "Заполните название и тему",
};
const say = (e: unknown) => (e instanceof Error && ERRORS[e.message]) || (e instanceof Error && /[а-я]/i.test(e.message) ? e.message : "Не получилось сохранить. Попробуйте ещё раз");

async function call<T = unknown>(action: string, data: Record<string, unknown>): Promise<T> {
  const r = await api("/api/community/admin", { method: "POST", body: JSON.stringify({ action, ...data }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
}

const duration = (file: File) =>
  new Promise<number>((done) => {
    if (!file.type.startsWith("video/")) return done(0);
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    const end = (n: number) => { URL.revokeObjectURL(url); done(n); };
    v.preload = "metadata";
    v.onloadedmetadata = () => end(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => end(0);
    setTimeout(() => end(0), 5000);
    v.src = url;
  });

// Через XMLHttpRequest, потому что fetch не показывает ход отправки
const put = (url: string, file: File, onStep: (p: number) => void) =>
  new Promise<void>((ok, bad) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onStep(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? ok() : bad(new Error("Файл не загрузился. Попробуйте ещё раз")));
    x.onerror = () => bad(new Error("Связь прервалась. Попробуйте ещё раз"));
    x.send(file);
  });

function TopicSelect({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  return (
    <label className={m("f")}>
      Тема
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>Выберите тему</option>
        {TOPICS.map((t, i) => <option key={t.key} value={t.key}>{i + 1}. {t.title}</option>)}
      </select>
    </label>
  );
}

export function AdminView({ post, topic }: { post?: number; topic?: Topic }) {
  const { items, pop } = useApp();
  const item = items.find((i) => i.id === post);
  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      {item ? <Manage item={item} /> : post ? <p>Материал скрыт</p> : <><Create topic={topic} /><Import /><Hidden /></>}
    </main>
  );
}

function Create({ topic: start }: { topic?: Topic }) {
  const { reload, push, pop } = useApp();
  const [title, setTitle] = useState(""), [text, setText] = useState(""), [topic, setTopic] = useState<string>(start || "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const { id } = await call<{ id: number }>("post.create", { title, text, topic });
      await reload();
      pop();
      push({ type: "admin", post: id });
    } catch (err) { setError(say(err)); setBusy(false); }
  };

  return (
    <>
      <h1 className={m("big")}>Новый<b>материал</b></h1>
      <form className={m("panel form")} style={{ marginTop: 0 }} onSubmit={submit}>
        <label className={m("f")}>Название<input value={title} maxLength={110} onChange={(e) => setTitle(e.target.value)} placeholder="Например, 100 млн $ офферы" /></label>
        <TopicSelect value={topic} onChange={setTopic} />
        <label className={m("f")}>Текст<textarea value={text} maxLength={20000} onChange={(e) => setText(e.target.value)} placeholder="Необязательно. Ссылки в тексте станут нажимаемыми" /></label>
        {error && <small className={m("err")} role="alert">{error}</small>}
        <button className={m("main")} disabled={busy || !title.trim() || !topic}>{busy ? "Сохраняем…" : "Создать и добавить уроки"}</button>
      </form>
    </>
  );
}

function Manage({ item }: { item: LibraryItem }) {
  const { reload, pop } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try { await fn(); await reload(); return true; } catch (e) { setError(say(e)); return false; }
  };
  const missing = item.lessons.filter(pendingLesson).length;

  return (
    <>
      <h1 style={{ fontSize: 28, lineHeight: 1.2, fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</h1>
      <section className={m("panel")}>
        <TopicSelect value={item.topic || ""} onChange={(t) => run(() => call("post.update", { id: item.id, topic: t }))} />
      </section>
      {error && <small className={m("err")} role="alert">{error}</small>}
      <section className={m("panel")}>
        <h2>Уроки</h2>
        <small>{missing ? `Без видео: ${missing} из ${item.lessons.length}. Нажмите на урок и добавьте файл или ссылку` : item.lessons.length ? "Все уроки открываются в приложении" : "Пока пусто"}</small>
        {item.lessons.map((l) => (
          <div key={l.key}>
            <button className={m("item")} aria-expanded={open === l.key} onClick={() => setOpen(open === l.key ? null : l.key)}>
              <span><b>{l.position}. {l.title}</b><small>{l.kind === "text" ? "Текст" : pendingLesson(l) ? "Нет видео" : l.kind === "document" ? "Файл загружен" : "Видео в приложении"}</small></span>
              <Ico n={pendingLesson(l) ? "next" : "ok"} size={20} />
            </button>
            {open === l.key && <LessonForm item={item} lesson={l} onDone={() => setOpen(null)} run={run} />}
          </div>
        ))}
        {open === "new" ? <LessonForm item={item} onDone={() => setOpen(null)} run={run} /> : <button className={m("main")} style={{ marginTop: 14 }} onClick={() => setOpen("new")}>Добавить урок</button>}
      </section>
      <button className={m("link")} onClick={async () => { if (await run(() => call("post.update", { id: item.id, hidden: true }))) pop(); }}>Скрыть материал</button>
    </>
  );
}

function LessonForm({ item, lesson, onDone, run }: { item: LibraryItem; lesson?: Lesson; onDone: () => void; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const { items } = useApp();
  const [title, setTitle] = useState(lesson?.title || ""), [url, setUrl] = useState("");
  const [state, setState] = useState(""), [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const target = { id: lesson?.lessonId, post: item.messageId, position: lesson?.position ?? item.lessons.length + 1, title };

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setError(""); setState(label);
    try { await fn(); await run(async () => {}); onDone(); } catch (e) { setError(say(e)); } finally { setState(""); }
  };
  const upload = (f: File) => act("Готовим файл…", async () => {
    const { path, url: to } = await call<{ path: string; url: string }>("lesson.upload", { name: f.name, size: f.size });
    const sec = await duration(f);
    await put(to, f, (p) => setState(p < 100 ? `Загружаем: ${p}%` : "Сохраняем…"));
    await call("lesson.save", { ...target, title: title || f.name.replace(/\.\w+$/, ""), path, type: f.type, name: f.name, size: f.size, duration: sec });
  });

  return (
    <div className={m("form")} style={{ display: "flex", flexDirection: "column", gap: 12, padding: "14px 0" }}>
      <label className={m("f")}>Название урока<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
      <button className={m("main")} disabled={!!state} onClick={() => file.current?.click()}>{state || "Загрузить файл до 50 МБ"}</button>
      <label className={m("f")}>Или ссылка на длинное видео<input value={url} inputMode="url" onChange={(e) => setUrl(e.target.value)} placeholder="YouTube, VK Видео, Rutube, Kinescope" /></label>
      {url.trim() && <button className={m("pill")} disabled={!!state} onClick={() => act("Сохраняем…", () => call("lesson.save", { ...target, url }))}>Сохранить ссылку</button>}
      {error && <small className={m("err")} role="alert">{error}</small>}
      {lesson?.lessonId && (
        <>
          {title.trim() && title !== lesson.title && <button className={m("pill")} disabled={!!state} onClick={() => act("Сохраняем…", () => call("lesson.update", { id: lesson.lessonId, title }))}>Сохранить название</button>}
          <label className={m("f")}>
            Перенести в другой материал
            <select value="" disabled={!!state} onChange={(e) => { const to = Number(e.target.value); act("Переносим…", () => call("lesson.update", { id: lesson.lessonId, post: to })); }}>
              <option value="" disabled>Выберите материал</option>
              {items.filter((i) => i.id !== item.id).map((i) => <option key={i.id} value={i.messageId}>{i.title}</option>)}
            </select>
          </label>
          <button className={m("link")} disabled={!!state} onClick={() => act("Скрываем…", () => call("lesson.update", { id: lesson.lessonId, hidden: true }))}>Скрыть урок</button>
        </>
      )}
    </div>
  );
}

const STEP = 20;
const STOP_AFTER_EMPTY = 300; // столько номеров подряд без сообщений — история закончилась

// Бот пересылает каждое сообщение чата обсуждений админу без звука и сразу удаляет: так он видит уроки
function Import() {
  const { reload } = useApp();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [log, setLog] = useState("");
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);

  const run = async () => {
    setBusy(true); setError(""); setLog("Начинаем…"); stop.current = false;
    let from = 1, empty = 0, currentPost: number | null = null, posts = 0, lessons = 0;
    try {
      while (!stop.current && empty < STOP_AFTER_EMPTY) {
        const r = await api("/api/admin/import", { method: "POST", body: JSON.stringify({ from, to: from + STEP - 1, currentPost }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        currentPost = d.currentPost; posts += d.posts; lessons += d.lessons;
        empty = d.found ? 0 : empty + STEP;
        from += STEP;
        setLog(`Проверено сообщений: ${from - 1}. Уроков: ${lessons}, новых постов: ${posts}`);
        if (d.errors?.length) setError(d.errors[0]);
      }
      const big = await api("/api/community/admin").then((r) => r.json()).then((d) => d.big as number).catch(() => 0);
      setLog((x) => `${x}. ${stop.current ? "Остановлено" : "Готово"}${big ? `. Видео больше 20 МБ: ${big}, для них нужен файл или ссылка` : ""}`);
      await reload();
    } catch (e) { setError(say(e)); }
    setBusy(false);
  };

  return (
    <section className={m("panel")}>
      <h2>Уроки из канала</h2>
      <p style={{ fontSize: 14, color: "var(--soft)", margin: "6px 0 14px" }}>
        Бот пройдёт по комментариям под постами и заберёт видео, файлы и тексты команды. Для этого @mntrapp_bot должен быть администратором чата обсуждений.
      </p>
      {log && <p role="status" style={{ fontSize: 14, marginBottom: 12 }}>{log}</p>}
      {error && <small className={m("err")} role="alert" style={{ marginBottom: 12 }}>{error}</small>}
      <button className={m("main")} onClick={busy ? () => { stop.current = true; } : run}>{busy ? "Остановить" : "Забрать уроки"}</button>
    </section>
  );
}

function Hidden() {
  const { reload } = useApp();
  const [list, setList] = useState<{ id: number; title: string }[]>([]);
  const load = useCallback(() => api("/api/community/admin").then((r) => (r.ok ? r.json() : { hidden: [] })).then((d) => setList(d.hidden)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  if (!list.length) return null;
  return (
    <section className={m("panel")}>
      <h2>Скрытые</h2>
      {list.map((p) => (
        <button key={p.id} className={m("item")} onClick={() => call("post.update", { id: p.id, hidden: false }).then(() => Promise.all([load(), reload()])).catch(() => {})}>
          <span><b>{p.title}</b><small>Нажмите, чтобы вернуть</small></span>
        </button>
      ))}
    </section>
  );
}
