"use client";

import { useState } from "react";
import { haptic, openLink } from "@/lib/client";
import type { LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { BackButton, m } from "./dawn";
import { Prose } from "./Prose";

interface Link { url: string; label: string }
interface Bonus { key: string; title: string; hint: string; value: string; code: string; text: string; links: Link[] }

const URL_RE = /https?:\/\/[^\s)]+/g;
const noEmoji = (t: string) => t.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// На карточке важно, на что скидка: убираем эмодзи, вводные слова и сам размер, он уже написан крупно
const clean = (t: string) =>
  cap(noEmoji(t).replace(/^наши [^—]*—\s*/i, "").replace(/^скидка \d+\s?% на\s+/i, "").replace(/^\d+\s?(%|к)\s+/i, "").replace(/\s+—\s.*$/, ""));

// Скидку, код и ссылки берём прямо из текста поста, отдельно заполнять ничего не нужно
function bonusOf(key: string, title: string, body: string): Bonus {
  const all = `${title}\n${body}`, links: Link[] = [], text: string[] = [], points: string[] = [];
  for (const raw of body.split("\n")) {
    const urls = raw.match(URL_RE);
    if (urls) {
      // Строка со ссылкой становится кнопкой
      const label = noEmoji(raw.replace(URL_RE, "")).replace(/[:—\s]+$/, "");
      urls.forEach((url) => links.push({ url, label: label && label.length <= 32 ? label : new URL(url).hostname.replace(/^www\./, "") }));
      continue;
    }
    if (/^\s*#/.test(raw) || /по ссылке\s*\P{L}*$/iu.test(raw)) continue;
    if (/^\s*([—–-]|\p{Extended_Pictographic})/u.test(raw) && !/промокод/i.test(raw)) points.push(noEmoji(raw).replace(/^[—–-]\s*/, "").split(/\s+—\s|:\s/)[0]);
    text.push(raw);
  }
  return {
    key, title: clean(title), hint: cap(points.slice(0, 3).join(", ").toLowerCase().replace(/vpn/g, "VPN").replace(/esim/g, "eSIM")),
    value: /(\d+)\s?%/.exec(all)?.[0].replace(/\s/g, "") || /\d+\s?к(?=[\s.,]|$)/i.exec(all)?.[0].replace(/\s/g, "") || "",
    code: /промокод[а-яё]*\s+([A-Z0-9]{3,})/i.exec(all)?.[1] || "",
    text: text.join("\n").replace(/\n{3,}/g, "\n\n").trim(), links,
  };
}
// Если текст начинается с заголовка поста, второй раз его не показываем
const withoutTitle = (i: LibraryItem) => (noEmoji(i.body).startsWith(noEmoji(i.title)) ? i.body.split("\n").slice(1).join("\n") : i.body);
const bonusesOf = (items: LibraryItem[]) =>
  items.filter((i) => i.kind === "promo" && !i.topic).flatMap((i) =>
    i.lessons.length ? i.lessons.map((l) => bonusOf(l.key, l.title, l.description || "")) : [bonusOf(`p${i.id}`, i.title, withoutTitle(i))]);

export function Bonuses() {
  const { items, push } = useApp();
  const list = bonusesOf(items);
  if (!list.length) return null;
  return (
    <>
      <div className={m("bar")} style={{ marginTop: 4 }}><h2 className={m("sub")}>Бонусы для своих</h2><small>{list.length} от партнёров</small></div>
      <div className={m("row coupons")}>
        {list.map((b) => (
          <button key={b.key} className={m("coupon")} onClick={() => push({ type: "bonus", key: b.key })}>
            <span><strong>{b.value ? `−${b.value}` : "Бонус"}</strong><b className="clamp-3">{b.title}</b>{b.hint && <small>{b.hint}</small>}</span>
            <i>Подробнее</i>
          </button>
        ))}
      </div>
    </>
  );
}

export function BonusView({ id }: { id: string }) {
  const { items, pop } = useApp();
  const [copied, setCopied] = useState(false);
  const b = bonusesOf(items).find((x) => x.key === id);
  const copy = async () => {
    try { await navigator.clipboard.writeText(b!.code); haptic("success"); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      {!b ? <p className={m("panel")}>Этого бонуса больше нет</p> : (
        <>
          <section className={m("panel deal")}>
            <strong>{b.value ? `−${b.value}` : "Бонус"}</strong>
            <h1>{b.title}</h1>
            <Prose text={b.text} />
          </section>
          {b.code && (
            <button className={m("dealcode")} onClick={copy} aria-label={`Скопировать промокод ${b.code}`}>
              <span><small>Промокод</small><b>{b.code}</b></span><i>{copied ? "Скопировано" : "Скопировать"}</i>
            </button>
          )}
          {b.links.map((l, i) => <button key={l.url} className={m(i ? "pill" : "main")} style={i ? { width: "100%" } : undefined} onClick={() => openLink(l.url)}>{i ? l.label : "Воспользоваться"}</button>)}
        </>
      )}
    </main>
  );
}
