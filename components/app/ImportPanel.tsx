"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/client";

const CHUNK = 20;
const STOP_AFTER_EMPTY = 300; // столько номеров подряд без сообщений — значит, история закончилась

// Загрузка уроков из старых комментариев. Бот пересылает каждое сообщение чата обсуждений
// вам в личку без звука и сразу удаляет — так он видит видео и сохраняет их как уроки.
export function ImportPanel() {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [log, setLog] = useState({ at: 0, found: 0, posts: 0, lessons: 0 });
  const [error, setError] = useState("");
  const stop = useRef(false);

  async function run() {
    setState("running");
    setError("");
    stop.current = false;
    let from = 1, empty = 0, currentPost: number | null = null;
    const total = { found: 0, posts: 0, lessons: 0 };
    while (!stop.current && empty < STOP_AFTER_EMPTY) {
      const res = await api("/api/admin/import", { method: "POST", body: JSON.stringify({ from, to: from + CHUNK - 1, currentPost }) });
      const d = await res.json();
      if (!res.ok) { setError(d.error || "Ошибка импорта"); setState("error"); return; }
      currentPost = d.currentPost;
      total.found += d.found; total.posts += d.posts; total.lessons += d.lessons;
      empty = d.found ? 0 : empty + CHUNK;
      from += CHUNK;
      setLog({ at: from - 1, ...total });
      if (d.errors?.length) setError(d.errors[0]);
    }
    setState("done");
  }

  return (
    <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: "var(--mc-ink-2)", border: "1px solid var(--mc-ink-border)" }}>
      <p className="font-bold">Загрузить уроки из комментариев</p>
      <p className="text-sm" style={{ color: "var(--mc-text-muted)" }}>
        Бот пройдет по всем сообщениям чата обсуждений и сохранит видео и файлы как уроки к постам.
        Каждое сообщение он на секунду перешлет вам в личку без звука и сразу удалит.
        Нужно, чтобы бот был администратором чата обсуждений. Новые уроки после этого сохраняются сами.
      </p>
      {state !== "idle" && (
        <p className="text-sm" style={{ color: "var(--mc-text)" }}>
          Проверено сообщений: {log.at}. Найдено: {log.found}, постов: {log.posts}, уроков: {log.lessons}
          {state === "done" && ". Готово"}
        </p>
      )}
      {error && <p className="text-sm" style={{ color: "#f87171" }}>{error}</p>}
      {state === "running" ? (
        <button onClick={() => (stop.current = true)} className="w-full py-3 rounded-xl text-sm font-semibold" style={{ background: "var(--mc-ink-3)" }}>
          Остановить
        </button>
      ) : (
        <button onClick={run} className="w-full py-3 rounded-xl text-sm font-semibold" style={{ background: "var(--blue)", color: "#fff" }}>
          {state === "done" ? "Запустить еще раз" : "Начать загрузку"}
        </button>
      )}
    </div>
  );
}
