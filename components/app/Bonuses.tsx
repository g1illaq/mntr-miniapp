"use client";

import { useState } from "react";
import { haptic, openLink } from "@/lib/client";
import { useApp } from "./ctx";
import { m } from "./dawn";

interface Bonus { key: string; id: number; lesson?: string; title: string; value: string; code: string; url: string; about: string }

const URL_RE = /https?:\/\/[^\s)]+/;
// Скидку, код и ссылку берём прямо из текста поста, отдельно заполнять ничего не нужно
function parse(text: string) {
  return {
    value: /(\d+)\s?%/.exec(text)?.[0].replace(/\s/g, "") || /\d+\s?к(?=[\s.,]|$)/i.exec(text)?.[0].replace(/\s/g, "") || "",
    code: /промокод[а-яё]*\s+([A-Z0-9]{3,})/i.exec(text)?.[1] || "",
    url: URL_RE.exec(text)?.[0] || "",
  };
}
const noEmoji = (t: string) => t.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim();
const about = (text: string) =>
  text.split("\n").map((l) => l.trim()).filter((l) => l && !URL_RE.test(l) && !l.startsWith("#") && !/промокод/i.test(l)).map((l) => noEmoji(l).replace(/^—\s*/, "")).join(" ");
// На купоне важно имя партнера: убираем эмодзи, вводные слова и скидку, она уже написана крупно
const clean = (t: string) => {
  const s = noEmoji(t).replace(/^наши [^—]*—\s*/i, "").replace(/^скидка \d+\s?% на\s+/i, "").replace(/^\d+\s?(%|к)\s+/i, "").replace(/\s+—\s.*$/, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function Bonuses() {
  const { items, push } = useApp();
  const [copied, setCopied] = useState("");
  const list = items.filter((i) => i.kind === "promo" && !i.topic).flatMap((i): Bonus[] =>
    i.lessons.length
      ? i.lessons.map((l) => ({ key: l.key, id: i.id, lesson: l.key, title: clean(l.title), about: about(l.description || ""), ...parse(`${l.title}\n${l.description || ""}`) }))
      : [{ key: `p${i.id}`, id: i.id, title: clean(i.title), about: about(i.body.split("\n").slice(1).join("\n")), ...parse(`${i.title}\n${i.body}`) }]
  );
  if (!list.length) return null;
  const copy = async (b: Bonus) => {
    try { await navigator.clipboard.writeText(b.code); haptic("success"); setCopied(b.key); setTimeout(() => setCopied(""), 1800); } catch { setCopied(""); }
  };
  return (
    <>
      <div className={m("bar")} style={{ marginTop: 4 }}><h2 className={m("sub")}>Бонусы для своих</h2><small>{list.length} от партнёров</small></div>
      <div className={m("row coupons")}>
        {list.map((b) => (
          <article key={b.key} className={m("coupon")}>
            <button onClick={() => push(b.lesson ? { type: "lesson", id: b.id, key: b.lesson } : { type: "item", id: b.id })}>
              <strong>{b.value ? `−${b.value}` : "Бонус"}</strong>
              <b className="clamp-2">{b.title}</b>
              <small className="clamp-2">{b.about}</small>
            </button>
            <div>
              {b.code && <button className={m("code")} onClick={() => copy(b)} aria-label={`Скопировать промокод ${b.code}`}>{copied === b.key ? "Скопировано" : b.code}</button>}
              {b.url && <button onClick={() => openLink(b.url)}>{b.code ? "Перейти" : "Получить"}</button>}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
