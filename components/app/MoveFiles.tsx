"use client";

import { useCallback, useEffect, useState } from "react";
import { adminRetry, mayLeave, setUploading } from "@/lib/lesson-upload";
import type { Move } from "@/lib/media-move";
import { displaySize } from "@/lib/homework";

// Переезд уже загруженных файлов в Timeweb. Блок виден, только пока есть что переносить
export function MoveFiles() {
  const [left, setLeft] = useState<Move[]>([]), [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const load = useCallback(async () => {
    try {
      const d = await adminRetry<{ ready: boolean; left: Move[] }>("storage.left", {});
      setLeft(d.left);
      return d.left.length;
    } catch { setNote("Timeweb не отвечает. Проверьте ключи и баланс, потом обновите страницу."); return -1; }
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    if (!busy) return;
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    addEventListener("beforeunload", stay);
    setUploading(true);
    return () => { removeEventListener("beforeunload", stay); setUploading(false); };
  }, [busy]);
  const move = async () => {
    if (!mayLeave()) return;
    setNote("");
    let failed = 0;
    for (const [i, f] of left.entries()) {
      setBusy(`Переносим ${i + 1} из ${left.length}`);
      try {
        let session = "";
        for (let index = 0; index < f.parts; index++) ({ session } = await adminRetry<{ session: string }>("storage.copy", { from: f.from, index, session }));
        await adminRetry("storage.relink", { from: f.from });
      } catch { failed++; }
    }
    setBusy("");
    const rest = await load();
    if (rest === 0) setNote("Готово: все файлы в Timeweb.");
    else if (failed) setNote(`Не перенеслось: ${failed}. Эти файлы открываются по-старому, попробуйте ещё раз.`);
  };
  if (!left.length && !note) return null;
  return (
    <section className="m-panel">
      <h2>Переезд в Timeweb</h2>
      {left.length > 0 && <p>Осталось перенести: <b>{left.length}</b>, это <b>{displaySize(left.reduce((s, f) => s + f.size, 0))}</b>. Уроки всё это время открываются.</p>}
      {left.length > 0 && <button className="m-main" disabled={!!busy} onClick={move}>{busy || "Перенести файлы"}</button>}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
