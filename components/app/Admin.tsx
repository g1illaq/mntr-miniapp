"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { TOPICS, type Topic } from "@/lib/community";
import type { Lesson, LibraryItem } from "@/lib/types";
import { splitChapters } from "@/lib/watch";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { pendingLesson } from "./LessonView";
import { Members, MemberStats, Stats } from "./Stats";
import { EventsAdmin } from "./EventsAdmin";

const ERRORS: Record<string, string> = {
  auth: "Откройте приложение из бота заново",
  admin: "Управлять материалами может только команда",
  size: "Файл больше 50 МБ. Загрузите видео на YouTube, VK Видео, Rutube или Kinescope и вставьте ссылку",
  link: "Эту ссылку не узнаём. Подойдут YouTube, VK Видео, Rutube и Kinescope",
  fields: "Заполните название и тему",
  lesson: "Напишите название урока, а для текстового урока ещё и текст",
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

// Где материал лежит внутри темы
function PlaceSelect({ chat, onChange }: { chat: boolean; onChange: (chat: boolean) => void }) {
  return (
    <div className={m("f")}>Где в теме
      <div className={m("seg")} style={{ marginTop: 6 }} role="group" aria-label="Где в теме">
        {([[false, "Основные"], [true, "Из чата"]] as const).map(([v, t]) => <button key={t} type="button" aria-pressed={chat === v} onClick={() => chat !== v && onChange(v)}>{t}</button>)}
      </div>
    </div>
  );
}

export function AdminView({ post, topic, chat, member }: { post?: number; topic?: Topic; chat?: boolean; member?: number }) {
  const { pop } = useApp();
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      {member || post || topic ? <AdminBody post={post} topic={topic} chat={chat} member={member} /> : <Hub />}
    </main>
  );
}

// Одна карточка: участник, материал или новый материал
export function AdminBody({ post, topic, chat, member }: { post?: number; topic?: Topic; chat?: boolean; member?: number }) {
  const { items } = useApp();
  const item = items.find((i) => i.id === post);
  if (member) return <MemberStats id={member} />;
  return item ? <Manage item={item} /> : post ? <p>Материал скрыт</p> : <Create topic={topic} chat={chat} />;
}

export const ADMIN_PARTS = [["stats", "Аналитика"], ["members", "Участники"], ["items", "Материалы"], ["events", "Календарь"]] as const;
export type AdminPartKey = (typeof ADMIN_PARTS)[number][0];
export function AdminPart({ part }: { part: AdminPartKey }) {
  return part === "stats" ? <Stats /> : part === "members" ? <Members /> : part === "items" ? <ItemsAdmin /> : <EventsAdmin />;
}

function Hub() {
  const [part, setPart] = useState<AdminPartKey>("stats");
  return (
    <>
      <h1 className={m("big")} style={{ fontSize: 34 }}><b>Админка</b></h1>
      <div className={m("seg")} role="group" aria-label="Раздел">{ADMIN_PARTS.map(([k, t]) => <button key={k} aria-pressed={part === k} onClick={() => setPart(k)}>{t}</button>)}</div>
      <AdminPart part={part} />
    </>
  );
}

function ItemsAdmin() {
  const { items, push, loading } = useApp();
  const [adding, setAdding] = useState(false);
  const list = items.map((i) => ({ item: i, missing: i.lessons.filter(pendingLesson).length })).sort((a, b) => b.missing - a.missing);
  const total = list.reduce((n, x) => n + x.missing, 0);
  if (adding) return <><button className={m("pill")} onClick={() => setAdding(false)}>К списку</button><Create onDone={() => setAdding(false)} /></>;
  return (
    <>
      <button className={m("main")} onClick={() => setAdding(true)}>Новый материал</button>
      <section className={m("panel")}>
        <h2>Все материалы</h2>
        <small>{loading ? "Загружаем…" : total ? `Ждут загрузки: ${total}. Выберите материал и добавьте файл или ссылку` : "Все уроки открываются в приложении"}</small>
        {list.map(({ item, missing }) => (
          <button key={item.id} className={m("item")} onClick={() => push({ type: "admin", post: item.id })}>
            <span><b>{item.title}</b><small>{missing ? `Не загружено: ${missing} из ${item.lessons.length}` : item.lessons.length ? `Уроков: ${item.lessons.length}, всё на месте` : "Уроков пока нет"}</small></span>
            <Ico n={missing ? "next" : "ok"} size={20} />
          </button>
        ))}
      </section>
      <Hidden />
    </>
  );
}

function Create({ topic: start, chat: startChat = false, onDone }: { topic?: Topic; chat?: boolean; onDone?: () => void }) {
  const { reload, push, pop } = useApp();
  const [title, setTitle] = useState(""), [text, setText] = useState(""), [topic, setTopic] = useState<string>(start || ""), [chat, setChat] = useState(startChat);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const { id } = await call<{ id: number }>("post.create", { title, text, topic, chat });
      await reload();
      if (onDone) onDone(); else pop();
      push({ type: "admin", post: id });
    } catch (err) { setError(say(err)); setBusy(false); }
  };

  return (
    <>
      <h1 className={m("big")}>Новый<b>материал</b></h1>
      <form className={m("panel form")} style={{ marginTop: 0 }} onSubmit={submit}>
        <label className={m("f")}>Название<input value={title} maxLength={110} onChange={(e) => setTitle(e.target.value)} placeholder="Например, 100 млн $ офферы" /></label>
        <TopicSelect value={topic} onChange={setTopic} />
        <PlaceSelect chat={chat} onChange={setChat} />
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
  const [only, setOnly] = useState(missing > 0); // сначала то, что нужно загрузить
  const shown = only && missing ? item.lessons.filter(pendingLesson) : item.lessons;

  return (
    <>
      <h1 style={{ fontSize: 28, lineHeight: 1.2, fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</h1>
      <BlockForm item={item} run={run} />
      <section className={m("panel")}>
        <TopicSelect value={item.topic || ""} onChange={(t) => run(() => call("post.update", { id: item.id, topic: t }))} />
        <div style={{ height: 14 }} />
        <PlaceSelect chat={item.fromChat} onChange={(chat) => run(() => call("post.update", { id: item.id, chat }))} />
      </section>
      {error && <small className={m("err")} role="alert">{error}</small>}
      <section className={m("panel")}>
        <h2>Уроки</h2>
        <small>{missing ? `Не загружено: ${missing} из ${item.lessons.length}. Нажмите на урок и добавьте файл или ссылку` : item.lessons.length ? "Все уроки открываются в приложении" : "Пока пусто"}</small>
        {missing > 0 && missing < item.lessons.length && <button className={m("pill")} style={{ margin: "12px 0 4px" }} aria-pressed={!only} onClick={() => setOnly(!only)}>{only ? "Показать все уроки" : "Только незагруженные"}</button>}
        {shown.map((l) => (
          <div key={l.key}>
            <button className={m("item")} aria-expanded={open === l.key} onClick={() => setOpen(open === l.key ? null : l.key)}>
              <span><b>{l.position}. {l.title}</b><small>{l.kind === "text" ? "Текст" : pendingLesson(l) ? (l.kind === "document" ? "Нет файла" : "Нет видео") : l.kind === "document" ? "Файл загружен" : "Видео в приложении"}</small></span>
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

// Название, описание и время блока. Пост в канале при этом не меняется
function BlockForm({ item, run }: { item: LibraryItem; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const was = { title: item.title, summary: item.subtitle, text: item.body, minutes: item.studyMin ? String(item.studyMin) : "" };
  const [open, setOpen] = useState(false), [v, setV] = useState(was), [busy, setBusy] = useState(false);
  const changed = Object.fromEntries((Object.keys(was) as (keyof typeof was)[]).filter((k) => v[k].trim() !== was[k].trim()).map((k) => [k, v[k].trim()]));
  if (!open) return <button className={m("pill")} onClick={() => { setV(was); setOpen(true); }}>Изменить название и описание</button>;
  const save = async () => {
    setBusy(true);
    if (await run(() => call("post.update", { id: item.id, ...changed }))) setOpen(false);
    setBusy(false);
  };
  return (
    <section className={m("panel")}>
      <h2>О блоке</h2>
      <div className={m("stack")}>
        <label className={m("f")}>Название<input value={v.title} maxLength={110} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
        <label className={m("f")}>Коротко о блоке<textarea value={v.summary} maxLength={400} onChange={(e) => setV({ ...v, summary: e.target.value })} /></label>
        <label className={m("f")}>Время на освоение, минут<input value={v.minutes} inputMode="numeric" placeholder="Пусто: считаем по урокам" onChange={(e) => setV({ ...v, minutes: e.target.value.replace(/\D/g, "") })} /></label>
        <label className={m("f")}>Полный текст<textarea value={v.text} maxLength={20000} style={{ minHeight: 180 }} onChange={(e) => setV({ ...v, text: e.target.value })} /></label>
        <div className={m("btns")}>
          <button className={m("pill")} onClick={() => setOpen(false)}>Отмена</button>
          <button className={m("main")} disabled={busy || !v.title.trim() || !Object.keys(changed).length} onClick={save}>{busy ? "Сохраняем…" : "Сохранить"}</button>
        </div>
      </div>
    </section>
  );
}

function LessonForm({ item, lesson, onDone, run }: { item: LibraryItem; lesson?: Lesson; onDone: () => void; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const { items } = useApp();
  const [title, setTitle] = useState(lesson?.title || ""), [url, setUrl] = useState("");
  const [description, setDescription] = useState(lesson?.description || ""), [release, setRelease] = useState(lesson?.releaseOn || "");
  const [state, setState] = useState(""), [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const target = { id: lesson?.lessonId, post: item.messageId, position: lesson?.position ?? item.lessons.length + 1, title, description, release };
  const ready = !!lesson && (lesson.playable || lesson.kind === "text"); // урок уже можно открыть
  const codes = splitChapters(description).chapters.length;
  const changed = !lesson || title.trim() !== lesson.title || description.trim() !== (lesson.description || "").trim() || release !== (lesson.releaseOn || "");
  const saveText = (kind?: "text") => act("Сохраняем…", () => call(lesson?.lessonId ? "lesson.update" : "lesson.plan", lesson?.lessonId ? { id: lesson.lessonId, title, description, release } : { ...target, kind }));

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
      <label className={m("f")}>Описание и тайм-коды<textarea value={description} maxLength={8000} style={{ minHeight: 150 }} placeholder={"О чём урок\n\n00:00 Вступление\n02:05 История денег"} onChange={(e) => setDescription(e.target.value)} />
        <small>{codes ? `Нашли тайм-коды: ${codes}. Участник нажмёт и попадёт на это место в видео` : "Тайм-код это строка, которая начинается со времени: 02:05 История денег"}</small>
      </label>
      {!ready && <label className={m("f")}>Когда выйдет<input type="date" value={release} onChange={(e) => setRelease(e.target.value)} /><small>Дата появится у урока и в календаре. Пусто: будет «скоро»</small></label>}
      {changed && <button className={m("pill")} disabled={!!state || !title.trim()} onClick={() => saveText()}>{lesson ? "Сохранить изменения" : "Запланировать без файла"}</button>}
      {!lesson && description.trim() && <button className={m("pill")} disabled={!!state || !title.trim()} onClick={() => saveText("text")}>Добавить как текстовый урок</button>}
      <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
      <button className={m("main")} disabled={!!state} onClick={() => file.current?.click()}>{state || "Загрузить файл до 50 МБ"}</button>
      <label className={m("f")}>Или ссылка на видео любой длины<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="YouTube, VK Видео, Rutube, Kinescope" /></label>
      {url.trim() && <button className={m("pill")} disabled={!!state} onClick={() => act("Сохраняем…", () => call("lesson.save", { ...target, url }))}>Сохранить ссылку</button>}
      {error && <small className={m("err")} role="alert">{error}</small>}
      {lesson?.lessonId && (
        <>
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
