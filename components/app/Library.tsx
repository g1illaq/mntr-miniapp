"use client";

import { useMemo } from "react";
import { courseProgress, plural } from "@/lib/gamification";
import { useApp, TAG_LABEL } from "./ctx";
import { CourseCard, ItemRow } from "./Cards";
import { IconSearch } from "./icons";

const KINDS = [
  { id: "all", label: "Все" },
  { id: "course", label: "Курсы" },
  { id: "collection", label: "Подборки" },
  { id: "video", label: "Видео" },
  { id: "article", label: "Статьи" },
  { id: "promo", label: "Для участников" },
  { id: "saved", label: "Избранное" },
];
const STATUSES = [
  { id: "new", label: "Не начато" },
  { id: "doing", label: "В процессе" },
  { id: "done", label: "Пройдено" },
];

export function Library() {
  const { items, loading, progress, libraryFilter: f, setLibraryFilter } = useApp();

  const topics = useMemo(() => {
    const count = new Map<string, number>();
    items.forEach((i) => i.tags.forEach((t) => TAG_LABEL[t] && count.set(t, (count.get(t) || 0) + 1)));
    return [...count.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);
  }, [items]);

  const list = useMemo(() => {
    const q = f.query.trim().toLowerCase();
    return items.filter((i) => {
      if (f.kind === "saved" && !progress.saved.includes(String(i.id))) return false;
      if (f.kind.startsWith("#") && !i.tags.includes(f.kind.slice(1))) return false;
      if (!["all", "saved"].includes(f.kind) && !f.kind.startsWith("#") && i.kind !== f.kind) return false;
      const p = courseProgress(i, progress);
      if (f.status === "new" && p.started) return false;
      if (f.status === "doing" && (!p.started || p.complete)) return false;
      if (f.status === "done" && !p.complete) return false;
      if (q && !`${i.title} ${i.subtitle} ${i.body} ${i.lessons.map((l) => l.title).join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, progress, f]);

  const courses = items.filter((i) => i.kind === "course").length;

  return (
    <main className="screen">
      <header style={{ marginTop: 16, marginBottom: 18 }}>
        <h1 className="t-h1">Библиотека</h1>
        <p className="t-meta" style={{ marginTop: 4 }}>
          {items.length} {plural(items.length, "материал", "материала", "материалов")} из канала, из них {courses} {plural(courses, "курс", "курса", "курсов")}
        </p>
      </header>

      <label className="search">
        <IconSearch size={20} />
        <input
          type="search"
          placeholder="Название, тема или урок"
          value={f.query}
          onChange={(e) => setLibraryFilter({ query: e.target.value })}
          aria-label="Поиск по библиотеке"
        />
      </label>

      <div className="chips" style={{ marginTop: 14 }}>
        {KINDS.map((k) => (
          <button key={k.id} className="chip" aria-pressed={f.kind === k.id} onClick={() => setLibraryFilter({ kind: k.id })}>
            {k.label}
            {k.id === "saved" && progress.saved.length > 0 && <span style={{ marginLeft: 6, opacity: 0.6 }}>{progress.saved.length}</span>}
          </button>
        ))}
        {topics.map((t) => (
          <button key={t} className="chip" aria-pressed={f.kind === `#${t}`} onClick={() => setLibraryFilter({ kind: `#${t}` })}>
            {TAG_LABEL[t]}
          </button>
        ))}
      </div>

      <div className="segmented" style={{ marginTop: 12 }} role="group" aria-label="Статус">
        {STATUSES.map((s) => (
          <button key={s.id} aria-pressed={f.status === s.id} onClick={() => setLibraryFilter({ status: f.status === s.id ? "all" : s.id })} style={{ fontSize: 13 }}>
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: "grid", gap: 20, marginTop: 24 }}>
          <div className="skeleton" style={{ aspectRatio: "16 / 9" }} />
          <div className="skeleton" style={{ height: 76 }} />
        </div>
      ) : list.length === 0 ? (
        <div style={{ padding: "48px 8px", textAlign: "center" }}>
          <div className="t-h3">{f.kind === "saved" ? "В избранном пока пусто" : "Ничего не нашлось"}</div>
          <p className="t-body" style={{ marginTop: 6 }}>
            {f.kind === "saved"
              ? "Нажмите на закладку у курса или статьи, и он появится здесь."
              : "Попробуйте другой запрос или сбросьте фильтры."}
          </p>
          {f.kind !== "saved" && (
            <button className="btn btn-ghost btn-sm" style={{ marginTop: 16 }} onClick={() => setLibraryFilter({ kind: "all", status: "all", query: "" })}>
              Сбросить фильтры
            </button>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 24, display: "grid", gap: 28 }}>
          {list.filter((i) => i.kind === "course" || i.kind === "collection" || i.kind === "video").map((i) => <CourseCard key={i.id} item={i} />)}
          {list.some((i) => i.kind === "article" || i.kind === "promo") && (
            <div>
              {list.some((i) => i.kind === "course" || i.kind === "collection" || i.kind === "video") && <h2 className="t-h2" style={{ marginBottom: 6 }}>Статьи и подборки</h2>}
              {list.filter((i) => i.kind === "article" || i.kind === "promo").map((i) => <ItemRow key={i.id} item={i} />)}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
