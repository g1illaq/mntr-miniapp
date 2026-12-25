"use client";

import type { LibraryItem } from "@/lib/types";
import { courseProgress, formatDuration, nextLesson, plural } from "@/lib/gamification";
import { useApp, KIND_LABEL, unit } from "./ctx";
import { Cover } from "./Cover";
import { IconBookmark, IconCheck, IconPlay } from "./icons";

export function itemMeta(item: LibraryItem): string {
  if (item.lessons.length > 1 || item.kind === "course" || item.kind === "collection") {
    const n = item.lessons.length;
    const u = unit(item.kind);
    const parts = [n ? `${n} ${plural(n, u.one, u.few, u.many)}` : `${u.list} в Telegram`];
    if (item.totalDuration) parts.push(formatDuration(item.totalDuration));
    return parts.join(", ");
  }
  if (item.kind === "video") return formatDuration(item.totalDuration) || "Видео";
  const min = Math.max(1, Math.round(item.body.length / 1100));
  return item.kind === "promo" ? "Предложение для участников" : `${min} мин чтения`;
}

// Большая карточка курса: обложка, прогресс, сколько участников проходят
export function CourseCard({ item }: { item: LibraryItem }) {
  const { progress, push, toggleSaved, newIds } = useApp();
  const p = courseProgress(item, progress);
  const saved = progress.saved.includes(String(item.id));
  return (
    <article style={{ position: "relative" }}>
      <button onClick={() => push({ type: "item", id: item.id })} style={{ display: "block", width: "100%", textAlign: "left" }}>
        <div style={{ position: "relative" }}>
          <Cover src={item.cover} title={item.title} radius={22} />
        </div>
        <div style={{ padding: "14px 4px 0" }}>
          <div className="t-meta" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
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
        </div>
      </button>
      <button
        onClick={() => toggleSaved(item.id)}
        aria-label={saved ? "Убрать из избранного" : "В избранное"}
        style={{ position: "absolute", right: 0, top: "calc(56.25% + 30px)", padding: 6, color: saved ? "var(--blue-text)" : "var(--faint)" }}
      >
        <IconBookmark size={22} filled={saved} />
      </button>
    </article>
  );
}

// Компактная строка: статьи, промо и «еще не изучали»
export function ItemRow({ item }: { item: LibraryItem }) {
  const { progress, push, newIds } = useApp();
  const p = courseProgress(item, progress);
  return (
    <button onClick={() => push({ type: "item", id: item.id })} style={{ display: "flex", gap: 14, alignItems: "center", width: "100%", textAlign: "left", padding: "10px 0" }}>
      <div style={{ width: 76, flexShrink: 0, position: "relative" }}>
        <Cover src={item.cover} title={item.title} ratio="1 / 1" radius={16} compact />
        {p.complete && (
          <span style={{ position: "absolute", right: -4, bottom: -4, width: 22, height: 22, borderRadius: "50%", background: "var(--blue)", color: "#fff", display: "grid", placeItems: "center", border: "2px solid var(--bg)" }}>
            <IconCheck size={12} />
          </span>
        )}
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="t-meta" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {newIds.has(item.id) && <span style={{ width: 6, height: 6, borderRadius: 3, background: "var(--blue)" }} />}
          {KIND_LABEL[item.kind]}
        </div>
        <div className="clamp-2" style={{ fontWeight: 600, fontSize: 15.5, lineHeight: 1.3, margin: "2px 0 3px" }}>{item.title}</div>
        <div className="t-meta">{p.started && p.total && !p.complete ? `${p.done} из ${p.total} пройдено` : itemMeta(item)}</div>
      </div>
    </button>
  );
}

// Горизонтальная карточка для ленты «Новое»
export function MiniCard({ item }: { item: LibraryItem }) {
  const { push, newIds } = useApp();
  return (
    <button onClick={() => push({ type: "item", id: item.id })} style={{ width: 236, flexShrink: 0, textAlign: "left" }}>
      <div style={{ position: "relative" }}>
        <Cover src={item.cover} title={item.title} radius={18} />
        {newIds.has(item.id) && <span style={{ position: "absolute", top: 10, right: 10, width: 10, height: 10, borderRadius: 5, background: "var(--blue)", boxShadow: "0 0 0 3px rgba(11,20,48,.6)" }} />}
      </div>
      <div className="clamp-2" style={{ fontWeight: 600, fontSize: 15, lineHeight: 1.3, marginTop: 10 }}>{item.title}</div>
      <div className="t-meta" style={{ marginTop: 3 }}>{KIND_LABEL[item.kind]}, {itemMeta(item).toLowerCase()}</div>
    </button>
  );
}

// «Продолжить»: следующий урок курса, который уже начат
export function ContinueCard({ item }: { item: LibraryItem }) {
  const { progress, openLesson, push } = useApp();
  const p = courseProgress(item, progress);
  const lesson = nextLesson(item, progress);
  return (
    <div className="panel" style={{ padding: 12, display: "flex", gap: 14, alignItems: "center" }}>
      <button onClick={() => (lesson ? openLesson(item, lesson) : push({ type: "item", id: item.id }))} style={{ width: 112, flexShrink: 0, position: "relative" }} aria-label="Смотреть">
        <Cover src={lesson?.thumb || item.cover} title={item.title} radius={14} compact />
        <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
          <span style={{ width: 38, height: 38, borderRadius: 19, background: "rgba(244,245,247,.94)", color: "#0b1430", display: "grid", placeItems: "center" }}>
            <IconPlay size={18} />
          </span>
        </span>
      </button>
      <button onClick={() => push({ type: "item", id: item.id })} style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
        <div className="t-meta clamp-2">{item.title}</div>
        <div className="clamp-2" style={{ fontWeight: 600, fontSize: 15.5, lineHeight: 1.3, margin: "3px 0 8px" }}>
          {lesson ? `${unit(item.kind).Title} ${lesson.position}. ${lesson.title}` : "Все пройдено"}
        </div>
        <div className="bar"><i style={{ width: `${Math.max(p.ratio * 100, 4)}%` }} /></div>
        <div className="t-meta" style={{ marginTop: 6 }}>{p.done} из {p.total}</div>
      </button>
    </div>
  );
}
