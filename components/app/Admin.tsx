"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ask } from "@/lib/ask";
import { api } from "@/lib/client";
import { TOPICS, type Topic } from "@/lib/community";
import type { LibraryItem } from "@/lib/types";
import { LessonEditor } from "./LessonEditor";
import { adminCall as call, mayLeave } from "@/lib/lesson-upload";
import { useApp } from "./ctx";
import { BackButton, Ico, m } from "./dawn";
import { pendingLesson } from "./LessonView";
import { Members, MemberStats, Stats } from "./Stats";
import { EventsAdmin } from "./EventsAdmin";

const ERRORS: Record<string, string> = {
  auth: "Откройте приложение из бота заново",
  admin: "Управлять материалами может только команда",

  link: "Эту ссылку не узнаём. Подойдут YouTube, VK Видео, Rutube и Kinescope",
  fields: "Заполните название и тему",
  lesson: "Напишите название урока, а для текстового урока ещё и текст",
};
const say = (e: unknown) => (e instanceof Error && ERRORS[e.message]) || (e instanceof Error && /[а-я]/i.test(e.message) ? e.message : "Не получилось сохранить. Попробуйте ещё раз");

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
  const { files } = useApp();
  const item = files.find((i) => i.id === post);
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
      <div className={m("seg")} role="group" aria-label="Раздел">{ADMIN_PARTS.map(([k, t]) => <button key={k} aria-pressed={part === k} onClick={() => mayLeave() && setPart(k)}>{t}</button>)}</div>
      <AdminPart part={part} />
    </>
  );
}

function ItemsAdmin() {
  const { files: items, push, loading } = useApp();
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
        {missing > 0 && missing < item.lessons.length && <button className={m("pill")} style={{ margin: "12px 0 4px" }} aria-pressed={!only} onClick={() => mayLeave() && setOnly(!only)}>{only ? "Показать все уроки" : "Только незагруженные"}</button>}
        {shown.map((l) => (
          <div key={l.key}>
            <button className={m("item")} aria-expanded={open === l.key} onClick={() => mayLeave() && setOpen(open === l.key ? null : l.key)}>
              <span><b>{l.position ? `${l.position}. ` : ""}{l.title}</b><small>{l.kind === "text" ? "Текст" : pendingLesson(l) ? (l.kind === "document" ? "Нет файла" : "Нет видео") : l.kind === "document" ? "Файл загружен" : "Видео в приложении"}</small></span>
              <Ico n={pendingLesson(l) ? "next" : "ok"} size={20} />
            </button>
            {open === l.key && <LessonEditor item={item} lesson={l} onDone={() => setOpen(null)} />}
          </div>
        ))}
        {open === "new" ? <LessonEditor item={item} onDone={() => setOpen(null)} /> : <button className={m("main")} style={{ marginTop: 14 }} onClick={() => mayLeave() && setOpen("new")}>Добавить урок</button>}
      </section>
      <button className={m("link")} onClick={async () => { if (await ask("Удалить материал и все его уроки?", "Вернуть можно в списке «Удалённые».") && await run(() => call("post.update", { id: item.id, hidden: true }))) pop(); }}>Удалить материал</button>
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

export function Hidden({ empty = false }: { empty?: boolean }) {
  const { reload } = useApp();
  const [list, setList] = useState<{ id: number; title: string; item?: string }[] | null>(null); // item: из какого блока урок
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await api("/api/community/admin");
      if (!r.ok) throw new Error();
      const d = await r.json();
      setList([...d.hidden, ...d.lessons]); setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { const task = setTimeout(load, 0); return () => clearTimeout(task); }, [load]);
  if (failed) return <button className={m("pill")} onClick={load}>Не удалось загрузить архив. Повторить</button>;
  if (!list || !list.length) return empty ? <section className={m("panel")}>{list ? "Удалённых уроков и блоков нет" : "Загружаем…"}</section> : null;
  return (
    <section className={m("panel")}>
      <h2>Удалённые</h2>
      {list.map((p) => (
        <button key={`${p.item}${p.id}`} className={m("item")} onClick={async () => { if (await ask(p.item === undefined ? "Вернуть блок в программу?" : "Вернуть урок в курс?", p.title, "Вернуть")) void call(p.item === undefined ? "post.update" : "lesson.update", { id: p.id, hidden: false }).then(() => Promise.all([load(), reload()])).catch(() => setFailed(true)); }}>
          <span><b>{p.title}</b><small>{p.item === undefined ? "Блок" : p.item || "Урок"} · Нажмите, чтобы вернуть</small></span>
        </button>
      ))}
    </section>
  );
}
