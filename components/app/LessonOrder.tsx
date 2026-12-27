"use client";
import { useState } from "react";
import { adminCall } from "@/lib/lesson-upload";
import { orderId } from "@/lib/lesson-parts";
import type { LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { Ico } from "./dawn";

// Перестановка уроков блока: перетащить, сдвинуть стрелкой или сразу выбрать, после какого урока поставить
export function LessonOrder({ item, onDone }: { item: LibraryItem; onDone: () => void }) {
  const { reload } = useApp();
  const [list, setList] = useState(() => item.lessons.filter((l) => !l.parent));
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
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await adminCall("lesson.order", { id: item.id, order: list.map(orderId) });
      await reload();
      onDone();
    } catch {
      setError("Порядок не сохранился. Проверьте интернет и нажмите «Сохранить» ещё раз.");
      setBusy(false);
    }
  };
  const bar = (
    <div className="mn-actions">
      <button className="mn-action" disabled={busy} onClick={onDone}>Отмена</button>
      <button className="mn-primary" disabled={busy || !moved} onClick={save}>{busy ? "Сохраняем…" : "Сохранить порядок"}</button>
    </div>
  );
  return (
    <div className="m-panel mn-order">
      <div className="mn-line mn-order-bar">
        <small>Перетащите урок, сдвиньте стрелкой или выберите, после какого урока его поставить. Файлы и домашнее задание переедут вместе с ним.</small>
        {bar}
      </div>
      {error && <p role="alert" className="m-err">{error}</p>}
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
            <option value="" disabled>Поставить…</option>
            <option value={0}>В самое начало</option>
            {list.filter((x) => x.key !== l.key).map((x, n) => <option key={x.key} value={n + 1}>После: {x.title}</option>)}
          </select>
          <button className="mn-action" aria-label={`Выше: ${l.title}`} disabled={busy || !i} onClick={() => move(l.key, i - 1)}><i className="mn-up"><Ico n="back" size={16} /></i></button>
          <button className="mn-action" aria-label={`Ниже: ${l.title}`} disabled={busy || i === list.length - 1} onClick={() => move(l.key, i + 1)}><i className="mn-down"><Ico n="back" size={16} /></i></button>
        </div>
      ))}
    </div>
  );
}
