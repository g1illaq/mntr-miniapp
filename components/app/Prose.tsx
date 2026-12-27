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

// Текст поста канала: маркеры и дефисы превращаем в пункты, «1.» в крупный номер, строку с двоеточием в подзаголовок.
// skip: название, которое уже стоит в шапке экрана
export function Prose({ text, skip }: { text: string; skip?: string }) {
  const lines = text.split("\n");
  return (
    <div className="prose">
      {lines.map((raw, i) => {
        const dash = /^\s*[—\-–•·]\s*\S/.test(raw), mark = /^\s*[\u{1F000}-\u{1FAFF}\u{2300}-\u{27BF}\u{2B00}-\u{2BFF}]/u.test(raw);
        const line = stripEmoji(raw).replace(/^[—\-–•·]\s*/, "");
        if (!line || (i === 0 && skip && line.replace(/[.:]$/, "") === skip)) return null;
        const no = line.match(/^(\d{1,2})[.)]\s*(?=\D)/);
        if (no) return <p key={i} className="no"><b>{no[1]}</b><span>{inline(line.slice(no[0].length))}</span></p>;
        const head = /:$/.test(line) && line.length < 60 && !dash;
        return <p key={i} className={head ? "head" : dash || (mark && i > 0) ? "li" : undefined}>{inline(line)}</p>;
      })}
    </div>
  );
}
