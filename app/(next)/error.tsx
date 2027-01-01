"use client";

import { useEffect } from "react";
import { m } from "@/components/app/dawn";

// Сломался один экран: вместо белой страницы предлагаем открыть приложение заново
export default function Broken({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="app"><main className={m("view bare")}>
      <div className={m("grow")} />
      <section className={m("panel")}>
        <h2>Этот экран не открылся</h2>
        <p style={{ fontSize: 15, color: "var(--soft)", margin: "6px 0 16px" }}>Ваши баллы и пройденные уроки <b>на месте</b>. Откройте приложение заново.</p>
        <button className={m("main")} onClick={() => location.reload()}>Открыть заново</button>
      </section>
    </main></div>
  );
}
