"use client";
import { useState } from "react";
import { adminRetry } from "@/lib/lesson-upload";
import { orderId } from "@/lib/lesson-parts";
import { TOPICS } from "@/lib/community";
import type { Lesson, LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { Ico } from "./dawn";

// Перестановка уроков курса: перетащить, сдвинуть стрелкой или сразу выбрать, после какого урока поставить. Отсюда же урок переносят в другой курс
export function LessonOrder({ item, onDone }: { item: LibraryItem; onDone: (note?: string) => void }) {
  const { items, reload } = useApp();
  const [list, setList] = useState(() => item.lessons.filter((l) => !l.parent));
  const [away, setAway] = useState<{ lesson: Lesson; to: LibraryItem }[]>([]);
  const [drag, setDrag] = useState<string | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const move = (key: string, to: number) => {
    setList((old) => {
      const rest = old.filter((l) => l.key !== key), one = old.find((l) => l.key === key)!;
      return [...rest.slice(0, to), one, ...rest.slice(to)];
    });
    setMoved(key);
  };
  const send = (lesson: Lesson, id: number) => {
    const to = items.find((i) => i.id === id);
    if (!to) return;
    setList((old) => old.filter((l) => l.key !== lesson.key));
    setAway((old) => [...old, { lesson, to }]);
  };
  // Передумали: урок возвращается в конец списка, место можно выбрать заново
  const back = (lesson: Lesson) => {
    setAway((old) => old.filter((x) => x.lesson.key !== lesson.key));
    setList((old) => [...old, lesson]);
    setMoved(lesson.key);
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      if (away.length) await adminRetry("lesson.move", { moves: away.map((x) => ({ id: x.lesson.lessonId, post: x.to.messageId })) });
      if (moved && list.length) await adminRetry("lesson.order", { id: item.id, order: list.map(orderId) });
      await reload();
      onDone(away.length ? `Перенесено: ${away.map((x) => `«${x.lesson.title}» в «${x.to.title}»`).join(", ")}. Место в новом курсе можно поменять там же, кнопкой «Порядок и перенос».` : undefined);
    } catch {
      setError("Не сохранилось. Проверьте интернет и нажмите «Сохранить» ещё раз.");
      setBusy(false);
    }
  };
  const others = items.filter((i) => i.id !== item.id), named = new Set<string>(TOPICS.map((t) => t.key));
  const groups = [...TOPICS.map((t) => [t.title, others.filter((i) => i.topic === t.key)] as const), ["Без темы", others.filter((i) => !i.topic || !named.has(i.topic))] as const].filter(([, x]) => x.length);
  const bar = (
    <div className="mn-actions">
      <button className="mn-action" disabled={busy} onClick={() => onDone()}>Отмена</button>
      <button className="mn-primary" disabled={busy || (!moved && !away.length)} onClick={save}>{busy ? "Сохраняем…" : "Сохранить"}</button>
    </div>
  );
  return (
    <div className="m-panel mn-order">
      <div className="mn-line mn-order-bar">
        <small>Перетащите урок, сдвиньте стрелкой или выберите точное <b>место</b>. Чтобы перенести его в другой курс, выберите <b>«В курс»</b>: файлы, домашнее задание и отметки «пройден» переедут вместе с ним.</small>
        {bar}
      </div>
      {error && <p role="alert" className="m-err">{error}</p>}
      {away.map(({ lesson, to }) => (
        <div key={lesson.key} className="mn-row" data-away>
          <span className="mn-grow">{lesson.title}<small>Переедет в «{to.title}»</small></span>
          <button className="mn-action" aria-label={`Вернуть: ${lesson.title}`} disabled={busy} onClick={() => back(lesson)}>Вернуть</button>
        </div>
      ))}
      {list.map((l, i) => (
        <div
          key={l.key}
          className="mn-row"
          draggable={!busy}
          data-drag={drag === l.key || undefined}
          data-moved={moved === l.key || undefined}
          onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", l.title); setDrag(l.key); }}
          onDragOver={(e) => { if (drag) e.preventDefault(); if (drag && drag !== l.key) move(drag, i); }}
          onDrop={(e) => e.preventDefault()}
          onDragEnd={() => setDrag(null)}
        >
          <span className="mn-grip" aria-hidden>⠿</span>
          <span className="mn-grow">{l.title}</span>
          <select aria-label={`Переставить: ${l.title}`} value="" disabled={busy} onChange={(e) => move(l.key, Number(e.target.value))}>
            <option value="" disabled>Место…</option>
            <option value={0}>В самое начало</option>
            {list.filter((x) => x.key !== l.key).map((x, n) => <option key={x.key} value={n + 1}>После: {x.title}</option>)}
          </select>
          <select aria-label={`В другой курс: ${l.title}`} value="" disabled={busy || !l.lessonId} title={l.lessonId ? undefined : "Сначала загрузите урок"} onChange={(e) => send(l, Number(e.target.value))}>
            <option value="" disabled>В курс…</option>
            {groups.map(([name, list]) => <optgroup key={name} label={name}>{list.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>)}
          </select>
          <button className="mn-action" aria-label={`Выше: ${l.title}`} disabled={busy || !i} onClick={() => move(l.key, i - 1)}><i className="mn-up"><Ico n="back" size={16} /></i></button>
          <button className="mn-action" aria-label={`Ниже: ${l.title}`} disabled={busy || i === list.length - 1} onClick={() => move(l.key, i + 1)}><i className="mn-down"><Ico n="back" size={16} /></i></button>
        </div>
      ))}
    </div>
  );
}
