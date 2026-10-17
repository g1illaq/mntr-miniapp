"use client";

import { Fragment, type ReactNode } from "react";
import { stripEmoji } from "@/lib/text";
import { openLink } from "@/lib/client";

function inline(text: string): ReactNode[] {
  // ссылки + **жирный**
  return text.split(/(https?:\/\/[^\s)]+)/g).map((part, i) => {
    if (/^https?:\/\//.test(part)) {
      const label = part.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
      return (
        <a key={i} href={part} onClick={(e) => { e.preventDefault(); openLink(part); }}>
          {label.length > 42 ? label.slice(0, 40) + "…" : label}
        </a>
      );
    }
    return part.split(/\*\*(.*?)\*\*/g).map((s, j) => (j % 2 ? <strong key={`${i}-${j}`}>{s}</strong> : <Fragment key={`${i}-${j}`}>{s}</Fragment>));
  });
}

// Текст поста канала: эмодзи-маркеры превращаем в аккуратные пункты
export function Prose({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="prose">
      {lines.map((raw, i) => {
        const bulletLike = /^\s*([\u{1F000}-\u{1FAFF}\u{2300}-\u{27BF}\u{2B00}-\u{2BFF}]|[—\-–•·])/u.test(raw);
        const line = stripEmoji(raw).replace(/^[—\-–•·]\s*/, "");
        if (!line) return null;
        return (
          <p key={i} className={bulletLike && i > 0 ? "li" : undefined} style={bulletLike && i > 0 ? { marginBottom: 6 } : undefined}>
            {inline(line)}
          </p>
        );
      })}
    </div>
  );
}
