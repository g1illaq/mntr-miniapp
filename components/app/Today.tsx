"use client";

import { useMemo } from "react";
import { courseProgress, plural, WEEK_GOAL } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Mark, WeekRing } from "./Ring";
import { ContinueCard, ItemRow, MiniCard } from "./Cards";
import { IconFlame } from "./icons";

function weekLine(week: number): string {
  if (week === 0) return "Новая неделя. Пройдите три урока или материала, чтобы замкнуть кольцо.";
  if (week < WEEK_GOAL) {
    const left = WEEK_GOAL - week;
    return `Еще ${left} ${plural(left, "материал", "материала", "материалов")} до замкнутого кольца.`;
  }
  return "Кольцо этой недели замкнуто. Все, что сверху, идет в серию и опыт.";
}

export function Today() {
  const { user, items, loading, error, progress, stats, newIds, setTab, setLibraryFilter } = useApp();

  const inProgress = useMemo(
    () =>
      items
        .filter((i) => i.lessons.length > 1)
        .map((i) => ({ i, p: courseProgress(i, progress), last: Math.max(0, ...i.lessons.map((l) => new Date(progress.lessons[l.key]?.completedAt || progress.lessons[l.key]?.startedAt || 0).getTime())) }))
        .filter(({ p }) => p.started && !p.complete)
        .sort((a, b) => b.last - a.last)
        .map(({ i }) => i),
    [items, progress]
  );
  const fresh = useMemo(() => items.slice(0, 8), [items]);
  const untouched = useMemo(() => items.filter((i) => i.kind !== "promo" && !courseProgress(i, progress).started), [items, progress]);
  const newCount = items.filter((i) => newIds.has(i.id)).length;

  return (
    <main className="screen" style={{ position: "relative", overflow: "hidden" }}>
      <div className="dotgrid" />
      <div className="glow" style={{ width: 460, height: 460, top: 40, left: "50%", marginLeft: -230 }} />

      <header style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", height: 44 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 750, fontSize: 16, letterSpacing: "-0.02em" }}>
          <Mark size={24} color="var(--text)" />
          mntr comm
        </div>
        <button onClick={() => setTab("path")} className="pill pill-plain" style={{ height: 32, gap: 6 }} aria-label={`Серия ${stats.streak} дней`}>
          <IconFlame size={16} style={{ color: stats.streak ? "var(--blue-text)" : undefined }} />
          <span className="t-num">{stats.streak}</span>
        </button>
      </header>

      <section style={{ position: "relative", marginTop: 18 }}>
        <h1 className="t-display">{user.firstName ? `Привет, ${user.firstName}` : "Привет"}</h1>
        <p className="t-body" style={{ marginTop: 8, maxWidth: 330 }}>{weekLine(stats.week)}</p>

        <div style={{ display: "flex", justifyContent: "center", margin: "26px 0 6px" }}>
          <button onClick={() => setTab("path")} aria-label="Открыть прогресс">
            <WeekRing count={stats.week}>
              <div className="t-num" style={{ fontSize: 52, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>
                {Math.min(stats.week, WEEK_GOAL)}<span style={{ color: "var(--faint)" }}>/{WEEK_GOAL}</span>
              </div>
              <div className="t-meta" style={{ marginTop: 6 }}>за эту неделю</div>
            </WeekRing>
          </button>
        </div>

        <div className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", marginTop: 18 }}>
          {[
            { v: stats.streak, l: plural(stats.streak, "день подряд", "дня подряд", "дней подряд") },
            { v: stats.xp, l: "опыт, XP" },
            { v: stats.lessonsDone, l: plural(stats.lessonsDone, "урок", "урока", "уроков") },
          ].map((s, i) => (
            <button key={i} onClick={() => setTab("path")} style={{ padding: "14px 12px", borderLeft: i ? "1px solid var(--line)" : undefined, textAlign: "left" }}>
              <div className="t-num" style={{ fontSize: 22, fontWeight: 750 }}>{s.v}</div>
              <div className="t-meta" style={{ fontSize: 12 }}>{s.l}</div>
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="section" style={{ display: "grid", gap: 12 }}>
          <div className="skeleton" style={{ height: 112 }} />
          <div className="skeleton" style={{ height: 180 }} />
        </div>
      )}
      {error && !loading && <p className="t-body section">{error}</p>}

      {inProgress.length > 0 && (
        <section className="section" style={{ position: "relative" }}>
          <div className="section-head"><h2 className="t-h2">Продолжить</h2></div>
          <div style={{ display: "grid", gap: 10 }}>
            {inProgress.slice(0, 2).map((i) => <ContinueCard key={i.id} item={i} />)}
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="t-h2">
              Новое в канале{newCount > 0 && <span className="pill" style={{ marginLeft: 10, verticalAlign: 3 }}>{newCount}</span>}
            </h2>
            <button onClick={() => { setLibraryFilter({ kind: "all", status: "all" }); setTab("library"); }}>Все</button>
          </div>
          <div className="chips" style={{ gap: 14, alignItems: "flex-start" }}>
            {fresh.map((i) => <MiniCard key={i.id} item={i} />)}
          </div>
        </section>
      )}

      {untouched.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="t-h2">Еще не изучали</h2>
            <button onClick={() => { setLibraryFilter({ status: "new", kind: "all" }); setTab("library"); }}>
              {untouched.length} {plural(untouched.length, "материал", "материала", "материалов")}
            </button>
          </div>
          <div>{untouched.slice(0, 4).map((i) => <ItemRow key={i.id} item={i} />)}</div>
        </section>
      )}

      {!loading && !items.length && !error && (
        <section className="section panel" style={{ padding: 20 }}>
          <div className="t-h3">Материалы появятся здесь</div>
          <p className="t-body" style={{ marginTop: 6 }}>Как только в канале выйдет пост, он сразу попадет в библиотеку.</p>
        </section>
      )}
    </main>
  );
}
