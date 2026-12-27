"use client";

import type { LibraryItem } from "@/lib/types";
import { courseProgress, formatDuration, plural } from "@/lib/gamification";
import { lessonCount } from "@/lib/lesson-parts";
import { useApp, KIND_LABEL, unit } from "./ctx";
import { IconBookmark, IconCheck } from "./icons";

export function itemMeta(item: LibraryItem): string {
  if (item.lessons.length > 1 || item.kind === "course" || item.kind === "collection") {
    const n = lessonCount(item);
    const u = unit(item.kind);
    const parts = [n ? `${n} ${plural(n, u.one, u.few, u.many)}` : `${u.list} скоро`];
    if (item.totalDuration) parts.push(formatDuration(item.totalDuration));
    return parts.join(", ");
  }
  if (item.kind === "video") return formatDuration(item.totalDuration) || "Видео";
  const min = Math.max(1, Math.round(item.body.length / 1100));
  return item.kind === "promo" ? "Предложение для участников" : `${min} мин чтения`;
}

// Карточка курса: что внутри, прогресс, сколько участников проходят
export function CourseCard({ item }: { item: LibraryItem }) {
  const { progress, push, toggleSaved, newIds } = useApp();
  const p = courseProgress(item, progress);
  const saved = progress.saved.includes(String(item.id));
  return (
    <article className="panel" style={{ position: "relative" }}>
      <button onClick={() => push({ type: "item", id: item.id })} style={{ display: "block", width: "100%", textAlign: "left", padding: 18 }}>
        <div className="t-meta" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, minHeight: 22 }}>
          {newIds.has(item.id) && <span className="pill" style={{ height: 22, background: "var(--blue)", color: "#fff" }}>Новое</span>}
          {KIND_LABEL[item.kind]}
        </div>
        <h3 className="t-h3 clamp-2" style={{ paddingRight: 36 }}>{item.title}</h3>
        {item.subtitle && <p className="t-body clamp-2" style={{ fontSize: 14, marginTop: 4 }}>{item.subtitle}</p>}
        <div style={{ marginTop: 12 }}>
          {p.started && <div className="bar" style={{ marginBottom: 8 }}><i style={{ width: `${Math.max(p.ratio * 100, 4)}%` }} /></div>}
          <div className="t-meta" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>{p.complete ? "Пройден" : p.started && p.total ? `${p.done} из ${p.total}` : itemMeta(item)}</span>
            {item.learners > 1 && <span>{item.learners} {plural(item.learners, "участник", "участника", "участников")} проходят</span>}
          </div>
        </div>
      </button>
      <button
        onClick={() => toggleSaved(item.id)}
        aria-label={saved ? "Убрать из избранного" : "В избранное"}
        style={{ position: "absolute", right: 8, top: 8, width: 44, height: 44, display: "grid", placeItems: "center", color: saved ? "var(--blue-text)" : "var(--faint)" }}
      >
        <IconBookmark size={22} filled={saved} />
      </button>
    </article>
  );
}

// Компактная строка: статьи и промо
export function ItemRow({ item }: { item: LibraryItem }) {
  const { progress, push, newIds } = useApp();
  const p = courseProgress(item, progress);
  return (
    <button className="panel" onClick={() => push({ type: "item", id: item.id })} style={{ display: "flex", gap: 14, alignItems: "center", width: "100%", textAlign: "left", padding: "14px 18px", marginTop: 10 }}>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span className="t-meta" style={{ display: "block" }}>{newIds.has(item.id) && "Новое, "}{KIND_LABEL[item.kind]}</span>
        <span className="clamp-2" style={{ fontWeight: 600, fontSize: 15.5, lineHeight: 1.3, margin: "2px 0 3px" }}>{item.title}</span>
        <span className="t-meta">{p.started && p.total && !p.complete ? `${p.done} из ${p.total} пройдено` : itemMeta(item)}</span>
      </span>
      {p.complete && <span className="node" data-s="completed"><IconCheck size={12} /></span>}
    </button>
  );
}
