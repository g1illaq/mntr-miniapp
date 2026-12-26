"use client";

import { useState } from "react";
import { EVENT_TYPES, humanDate, type CommunityEvent } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { useApp } from "./ctx";
import { Ico, m } from "./dawn";

type Form = Omit<CommunityEvent, "id" | "call"> & { id?: number };

// События календаря. Дни выхода уроков сюда не входят: они берутся из самих уроков
export function EventsAdmin() {
  const { today } = useApp().community.state;
  const { data, failed, send } = useCommunityData<CommunityEvent[]>("events");
  const [form, setForm] = useState<Form | null>(null), [past, setPast] = useState(false);
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const open = (f: Form | null) => { setForm(f); setSure(false); setError(""); };
  const act = async (body: object) => {
    setBusy(true); setError("");
    try { await send(body); open(null); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  if (form) {
    const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
    return (
      <section className={m("panel")}>
        <h2>{form.id ? "Событие" : "Новое событие"}</h2>
        <div className={m("stack")}>
          <label className={m("f")}>Название<input value={form.title} maxLength={90} onChange={set("title")} /></label>
          <label className={m("f")}>Тип<select value={form.type} onChange={set("type")}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className={m("f")}>Дата<input type="date" value={form.date} onChange={set("date")} /></label>
          <label className={m("f")}>Время по Москве, если известно<input type="time" value={form.time} onChange={set("time")} /></label>
          <label className={m("f")}>Пояснение<input value={form.note} maxLength={200} onChange={set("note")} /></label>
          <label className={m("f")}>Ссылка на подключение<input value={form.url} inputMode="url" autoCapitalize="off" placeholder="https://" onChange={set("url")} /></label>
          {error && <small className={m("err")} role="alert">{error}</small>}
          <div className={m("btns")}>
            <button className={m("pill")} onClick={() => open(null)}>Отмена</button>
            <button className={m("main")} disabled={busy || !form.title.trim() || !form.date} onClick={() => act(form)}>{busy ? "Сохраняем…" : "Сохранить"}</button>
          </div>
          {form.id && <button className={m("link")} disabled={busy} onClick={() => (sure ? act({ action: "delete", id: form.id }) : setSure(true))}>{sure ? "Точно удалить? Нажмите ещё раз" : "Удалить событие"}</button>}
        </div>
      </section>
    );
  }
  const list = (data || []).filter((e) => past || e.date >= today), hidden = (data || []).length - list.length;
  return (
    <>
      <button className={m("main")} onClick={() => open({ title: "", type: "Эфир", date: today, time: "", note: "", url: "" })}>Новое событие</button>
      <section className={m("panel")}>
        <h2>События</h2>
        <small>Общий созвон в календаре красный, и к нему задают вопросы. Дни выхода уроков добавляются сами из даты урока</small>
        {failed && <small className={m("err")}>Не получилось загрузить</small>}
        {list.map((e) => (
          <button key={e.id} className={m("item")} onClick={() => open(e)}>
            <span><b>{e.title}</b><small>{[humanDate(e.date), e.time, e.type].filter(Boolean).join(", ")}</small></span><Ico n="next" size={20} />
          </button>
        ))}
        {hidden > 0 && <button className={m("link")} onClick={() => setPast(true)}>Показать прошедшие: {hidden}</button>}
      </section>
    </>
  );
}
