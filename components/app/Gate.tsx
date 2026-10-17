"use client";

import { openLink } from "@/lib/client";
import { WeekRing } from "./Ring";

const JOIN_LINK = "https://t.me/tribute/app?startapp=soqg";
const APP_LINK = "https://t.me/mntrcomm_bot/mntr";

export function Gate({ reason }: { reason: "denied" | "outside" }) {
  return (
    <div className="app" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", padding: "40px 24px", position: "relative", overflow: "hidden" }}>
      <div className="dotgrid" />
      <div className="glow" style={{ width: 420, height: 420, top: -60, left: -40 }} />
      <div style={{ position: "relative" }}>
        <WeekRing count={reason === "denied" ? 2 : 3} size={120} />
        <h1 className="t-display" style={{ margin: "28px 0 12px" }}>
          {reason === "denied" ? "Это пространство участников" : "Откройте приложение в Telegram"}
        </h1>
        <p className="t-body" style={{ marginBottom: 28, maxWidth: 380 }}>
          {reason === "denied"
            ? "Уроки, разборы и библиотека Mentor Community доступны по подписке. Оформите ее — и все материалы канала откроются здесь, с прогрессом и заметками."
            : "Прогресс и доступ к урокам привязаны к вашему Telegram-аккаунту, поэтому приложение работает внутри Telegram."}
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          {reason === "denied" ? (
            <>
              <button className="btn btn-primary btn-block" onClick={() => openLink(JOIN_LINK)}>Оформить подписку</button>
              <button className="btn btn-ghost btn-block" onClick={() => location.reload()}>Я уже участник, проверить снова</button>
            </>
          ) : (
            <a className="btn btn-primary btn-block" href={APP_LINK}>Открыть в Telegram</a>
          )}
        </div>
      </div>
    </div>
  );
}
