"use client";

import { formatDate } from "@/lib/gamification";
import { lessonName } from "@/lib/lesson-parts";
import { useApp } from "./ctx";
import { TopBar } from "./ItemView";

export function NotesView() {
  const { items, progress, openLesson, pop } = useApp();
  const groups = items
    .map((item) => ({ item, notes: item.lessons.filter((l) => progress.lessons[l.key]?.note?.trim()) }))
    .filter((g) => g.notes.length);

  return (
    <div className="push read">
      <TopBar />
      <div style={{ padding: "0 20px 48px" }}>
        <h1 className="t-h1" style={{ marginTop: 8 }}>Мои заметки</h1>
        <p className="t-meta" style={{ marginTop: 4, marginBottom: 22 }}>Главные мысли из уроков, в одном месте</p>
        {groups.length === 0 ? (
          <div className="panel" style={{ padding: 20 }}>
            <div className="t-h3">Заметок пока нет</div>
            <p className="t-body" style={{ marginTop: 6 }}>Под каждым уроком есть поле «Главная мысль урока». Запишите туда то, что заберете в работу.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 24 }}>
            {groups.map(({ item, notes }) => (
              <section key={item.id}>
                <h2 className="t-h3" style={{ marginBottom: 10 }}>{item.title}</h2>
                <div style={{ display: "grid", gap: 10 }}>
                  {notes.map((l) => {
                    const s = progress.lessons[l.key];
                    return (
                      <button key={l.key} className="panel" style={{ padding: 16, textAlign: "left" }} onClick={() => { pop(); openLesson(item, l); }}>
                        <div className="t-meta">{lessonName(l)}. {l.title}</div>
                        <p style={{ marginTop: 6, whiteSpace: "pre-line", lineHeight: 1.5 }}>{s.note}</p>
                        <div className="t-meta" style={{ marginTop: 8, fontSize: 12 }}>{formatDate(s.completedAt || s.startedAt)}</div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
