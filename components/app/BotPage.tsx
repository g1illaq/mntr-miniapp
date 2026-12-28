"use client";
import { useState } from "react";
import type { BotState } from "@/lib/community";
import { api } from "@/lib/client";
import { useCommunityData } from "@/lib/community-client";
import { Head } from "./PanelPages";

export function BotPage() {
  const { data, failed, load } = useCommunityData<BotState>("bot");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const connect = async () => {
    if (data?.other && !confirm(`Сейчас бот отвечает из другого сервиса: ${data.other}. После подключения те ответы перестанут работать. Подключить?`)) return;
    setBusy(true); setError("");
    try {
      const r = await api("/api/community/bot", { method: "POST", body: JSON.stringify({ replace: data?.other || "" }) });
      if (!r.ok) throw new Error();
      load();
    } catch { setError("Не получилось подключить. Попробуйте ещё раз."); }
    setBusy(false);
  };
  if (!data) return <><Head title="Бот" note="Приветствие и кнопка «Открыть»" /><section className="m-panel">{failed ? <>Не удалось спросить Telegram. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;
  return (
    <>
      <Head title="Бот" note="Приветствие и кнопка «Открыть»" />
      <section className="m-panel">
        {!data.key ? <><h2>Нет ключа бота</h2><small>Добавьте его в Vercel под именем COMMUNITY_BOT_TOKEN.</small></> : (
          <>
            <h2>@{data.name}: {data.on ? "подключён" : "ещё не подключён"}</h2>
            <small>{data.on ? "На «Старт» бот отвечает приветствием, слева от поля ввода стоит кнопка «Открыть»." : data.open ? "Нажмите кнопку, и бот начнёт встречать людей приветствием." : "Подключить можно после открытия новой версии для всех."}</small>
            {data.other && <p role="status">Сейчас бот отвечает из другого сервиса: <b>{data.other}</b></p>}
            {!data.on && <button className="mn-primary" disabled={busy || !data.open} onClick={connect}>{busy ? "Подключаем…" : "Подключить бота"}</button>}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  );
}
