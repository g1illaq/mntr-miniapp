"use client";

import { useMemo, useState } from "react";
import { CAPS, STUDY_DAY } from "@/lib/community";
import { courseProgress, dayCounts, dayKey, formatDate, LEVELS, plural, points, startOfWeek, WEEK_GOAL, XP } from "@/lib/gamification";
import { toPass } from "@/lib/lesson-parts";
import { useApp } from "./ctx";
import { IconCheck } from "./icons";
import { WeekRing } from "./Ring";

const WEEKS = 16;
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function Heatmap() {
  const { acts } = useApp();
  const counts = useMemo(() => dayCounts(acts), [acts]);
  const today = new Date();
  const start = startOfWeek(today);
  start.setDate(start.getDate() - (WEEKS - 1) * 7);

  const cells: { key: string; level: number; future: boolean; today: boolean; date: Date }[] = [];
  for (let i = 0; i < WEEKS * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const n = counts.get(dayKey(d)) || 0;
    cells.push({ key: dayKey(d), level: Math.min(n, 3), future: d > today, today: dayKey(d) === dayKey(today), date: d });
  }
  const monthMarks = Array.from({ length: WEEKS }, (_, w) => {
    const d = cells[w * 7].date;
    return d.getDate() <= 7 ? MONTHS_SHORT[d.getMonth()] : "";
  });

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${WEEKS}, 1fr)`, gap: 4, marginBottom: 6 }}>
        {monthMarks.map((m, i) => <span key={i} className="t-meta" style={{ fontSize: 11 }}>{m}</span>)}
      </div>
      <div className="heat" role="img" aria-label="Календарь активности за 16 недель">
        {cells.map((c) => (
          <i key={c.key} data-l={c.level || undefined} data-today={c.today} style={c.future ? { visibility: "hidden" } : undefined} />
        ))}
      </div>
      <div className="t-meta" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 8, fontSize: 11 }}>
        меньше
        {[0, 1, 2, 3].map((l) => <span key={l} className="heat" style={{ display: "inline-block", width: 10 }}><i data-l={l || undefined} /></span>)}
        больше
      </div>
    </div>
  );
}

function BadgeMark({ value, target }: { value: number; target: number }) {
  const done = value >= target;
  const r = 20, C = 2 * Math.PI * r;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="badge-mark" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--ring-dim)" strokeWidth="5" />
      <circle cx="28" cy="28" r={r} fill="none" stroke={done ? "var(--ring-base)" : "var(--blue)"} strokeWidth="5"
        strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(value / target, 1))} transform="rotate(-90 28 28)" strokeLinecap={done ? "butt" : "round"} />
      {done && (
        <>
          <circle cx="28" cy="8" r="7.5" fill="var(--bg)" />
          <circle cx="28" cy="8" r="5.5" fill="var(--blue)" />
          <circle cx="45.3" cy="38" r="7.5" fill="var(--bg)" />
          <circle cx="45.3" cy="38" r="5.5" fill="var(--blue)" />
          <circle cx="10.7" cy="38" r="7.5" fill="var(--bg)" />
          <circle cx="10.7" cy="38" r="5.5" fill="var(--blue)" />
        </>
      )}
    </svg>
  );
}

export function PathScreen() {
  const { items, progress, acts, stats, badges, push, setLibraryFilter } = useApp();
  const [showAll, setShowAll] = useState(false);
  const lv = stats.level;

  const untouched = useMemo(() => items.filter((i) => i.kind !== "promo" && !courseProgress(i, progress).started), [items, progress]);
  const lessonsLeft = useMemo(
    () => items.reduce((s, i) => s + toPass(i.lessons).filter((l) => progress.lessons[l.key]?.status !== "completed").length, 0),
    [items, progress]
  );

  const history = useMemo(() => {
    const groups: { day: string; rows: typeof acts }[] = [];
    for (const a of acts.slice(0, showAll ? 200 : 12)) {
      const day = formatDate(a.at);
      const g = groups[groups.length - 1];
      if (g && g.day === day) g.rows.push(a);
      else groups.push({ day, rows: [a] });
    }
    return groups;
  }, [acts, showAll]);

  const unlocked = badges.filter((b) => b.value >= b.target).length;

  return (
    <main className="screen">
      <header style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 className="t-display">Мои уроки</h1>
          <p className="t-meta" style={{ marginTop: 6 }}>Всё, что вы посмотрели и прочитали, и когда</p>
        </div>
        <WeekRing count={stats.week} size={92}><span className="t-num" style={{ fontSize: 20, fontWeight: 600 }}>{Math.min(stats.week, WEEK_GOAL)}/{WEEK_GOAL}</span></WeekRing>
      </header>

      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
          <div>
            <div className="t-meta">Уровень в обучении: {lv.index + 1} из {LEVELS.length}</div>
            <div className="t-h1" style={{ marginTop: 4 }}>{lv.name}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="t-num" style={{ fontSize: 30, fontWeight: 300, letterSpacing: "-0.04em", lineHeight: 1 }}>{lv.xp}</div>
            <div className="t-meta">{plural(lv.xp, "балл", "балла", "баллов")}</div>
          </div>
        </div>
        <div className="bar" style={{ height: 6, margin: "16px 0 8px" }}><i style={{ width: `${Math.max(lv.ratio * 100, 2)}%` }} /></div>
        <div className="t-meta">{lv.next ? `Еще ${points(lv.next.xp - lv.xp)} до уровня «${lv.next.name}»` : "Максимальный уровень. Вы задаете ритм сообществу."}</div>
        <div className="t-meta" style={{ marginTop: 6 }}>Здесь все баллы за учёбу. В рейтинг месяца идёт до {STUDY_DAY} в день и до {CAPS.study} за месяц.</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 16px", marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          {[["Урок", XP.lesson], ["Курс целиком", XP.course], ["Статья", XP.article], ["Заметка к уроку", XP.note]].map(([l, v]) => (
            <div key={l} className="t-meta" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{l}</span><span className="t-num t-blue">+{v}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="t-h2">Активность</h2>
          <span className="t-meta">серия {stats.streak}, лучшая {stats.best}</span>
        </div>
        <div className="panel" style={{ padding: 16 }}><Heatmap /></div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="t-h2">Достижения</h2>
          <span className="t-meta">{unlocked} из {badges.length}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {badges.map((b) => {
            const done = b.value >= b.target;
            return (
              <div key={b.id} className="badge panel" data-locked={!done} title={b.hint}>
                <BadgeMark value={b.value} target={b.target} />
                <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, color: done ? "var(--text)" : "var(--muted)" }}>{b.title}</div>
                <div className="t-meta" style={{ fontSize: 11, lineHeight: 1.3 }}>{done ? "получено" : b.target > 1 ? `${b.value} из ${b.target}` : b.hint}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2 className="t-h2">Еще впереди</h2></div>
        <button className="panel" onClick={() => { setLibraryFilter({ status: "new", kind: "all", query: "" }); push({ type: "library" }); }} style={{ width: "100%", padding: 16, textAlign: "left", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <div className="t-num" style={{ fontSize: 26, fontWeight: 300 }}>{lessonsLeft}</div>
            <div className="t-meta">{plural(lessonsLeft, "урок не пройден", "урока не пройдено", "уроков не пройдено")}</div>
          </div>
          <div>
            <div className="t-num" style={{ fontSize: 26, fontWeight: 300 }}>{untouched.length}</div>
            <div className="t-meta">{plural(untouched.length, "материал не открыт", "материала не открыто", "материалов не открыто")}</div>
          </div>
        </button>
      </section>

      <section className="section">
        <div className="section-head"><h2 className="t-h2">История</h2></div>
        {history.length === 0 ? (
          <div className="panel" style={{ padding: 20 }}>
            <div className="t-h3">Здесь появится ваш путь</div>
            <p className="t-body" style={{ marginTop: 6 }}>Отметьте первый урок, и он встанет сюда с датой и временем.</p>
            <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={() => push({ type: "library" })}>Выбрать урок</button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 18 }}>
            {history.map((g) => (
              <div key={g.day}>
                <div className="t-meta" style={{ marginBottom: 6, fontWeight: 600 }}>{g.day[0].toUpperCase() + g.day.slice(1)}</div>
                <div className="panel">
                  {g.rows.map((a, i) => (
                    <button key={i} className="row-btn" onClick={() => push({ type: "item", id: a.itemId })}>
                      <span className="node" data-s="completed"><IconCheck size={12} /></span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="clamp-2" style={{ fontWeight: 600, fontSize: 15, lineHeight: 1.3 }}>{a.title}</span>
                        {a.kind === "lesson" && <span className="t-meta clamp-2" style={{ display: "block", fontSize: 12.5 }}>{a.itemTitle}</span>}
                      </span>
                      <span className="t-meta t-num" style={{ fontSize: 12.5 }}>
                        {String(a.at.getHours()).padStart(2, "0")}:{String(a.at.getMinutes()).padStart(2, "0")}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {!showAll && acts.length > 12 && (
              <button className="btn btn-ghost btn-block btn-sm" onClick={() => setShowAll(true)}>Показать всю историю</button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
