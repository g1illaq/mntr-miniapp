"use client";

import { openLink } from "@/lib/client";
import { Backdrop, m } from "./dawn";

const JOIN_LINK = "https://t.me/tribute/app?startapp=soqg";
const APP_LINK = "https://t.me/mntrcomm_bot/mntr";

export function Gate({ reason }: { reason: "denied" | "outside" | "closed" }) {
  const denied = reason === "denied";
  return (
    <div className="app">
      <Backdrop src="peak-2" />
      <main className={m("view bare")}>
        <h1 className={m("big")} style={{ fontSize: 42 }}>Mentor<b>Community</b></h1>
        <div className={m("grow")} />
        <section className={m("panel")}>
          {reason === "closed" ? <><h2>Новая версия пока на проверке</h2><p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 0" }}>Скоро она откроется всем участникам.</p></> : <>
          <h2>{denied ? "Это пространство участников" : "Откройте приложение в Telegram"}</h2>
          <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>
            {denied
              ? "Уроки, практики и компетенции Mentor Community доступны по подписке. Оформите её, и приложение откроется."
              : "Прогресс и доступ к урокам привязаны к вашему Telegram-аккаунту, поэтому приложение работает внутри Telegram."}
          </p>
          {denied ? (
            <>
              <button className={m("main")} onClick={() => openLink(JOIN_LINK)}>Оформить подписку</button>
              <button className={m("link")} onClick={() => location.reload()}>Я уже участник, проверить снова</button>
            </>
          ) : (
            <a className={m("main")} href={APP_LINK}>Открыть в Telegram</a>
          )}
          </>}
        </section>
      </main>
    </div>
  );
}
