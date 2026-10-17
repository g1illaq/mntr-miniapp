"use client";

import { useState } from "react";
import { openLink } from "@/lib/client";
import { useApp, type ThemeMode } from "./ctx";
import { Mark } from "./Ring";
import { IconBookmark, IconChevron, IconInfo, IconNote, IconTelegram } from "./icons";

const CHANNEL_LINK = "https://t.me/c/3555330551";
const THEMES: { id: ThemeMode; label: string }[] = [
  { id: "auto", label: "Как в Telegram" },
  { id: "light", label: "Светлая" },
  { id: "dark", label: "Темная" },
];

export function Profile() {
  const { user, progress, stats, theme, setTheme, setTab, setLibraryFilter, push } = useApp();
  const [about, setAbout] = useState(false);
  const notes = Object.values(progress.lessons).filter((s) => s.note?.trim()).length;

  return (
    <main className="screen">
      <header style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 20 }}>
        <div style={{ width: 68, height: 68, borderRadius: 34, overflow: "hidden", background: "var(--raised)", display: "grid", placeItems: "center", flexShrink: 0, border: "2px solid var(--blue)" }}>
          {user.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <span style={{ fontSize: 26, fontWeight: 750 }}>{(user.firstName || "M")[0]}</span>
          )}
        </div>
        <div>
          <h1 className="t-h1">{user.firstName || "Участник"}</h1>
          <button className="pill" style={{ marginTop: 6 }} onClick={() => setTab("path")}>{stats.level.name}, {stats.xp} XP</button>
        </div>
      </header>

      <div className="panel" style={{ marginTop: 26 }}>
        <button className="row-btn" onClick={() => { setLibraryFilter({ kind: "saved", status: "all", query: "" }); setTab("library"); }}>
          <span className="icon-box"><IconBookmark size={20} /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontWeight: 600 }}>Избранное</span>
            <span className="t-meta">{progress.saved.length ? `${progress.saved.length} сохранено` : "Курсы и статьи, к которым хотите вернуться"}</span>
          </span>
          <IconChevron size={18} style={{ color: "var(--faint)" }} />
        </button>
        <button className="row-btn" onClick={() => push({ type: "notes" })}>
          <span className="icon-box"><IconNote size={20} /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontWeight: 600 }}>Мои заметки</span>
            <span className="t-meta">{notes ? `${notes} к урокам` : "Главные мысли, которые вы записали после уроков"}</span>
          </span>
          <IconChevron size={18} style={{ color: "var(--faint)" }} />
        </button>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <button className="row-btn" onClick={() => setAbout(true)}>
          <span className="icon-box"><IconInfo size={20} /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontWeight: 600 }}>Как здесь все устроено</span>
            <span className="t-meta">Кольцо недели, серия, уровни</span>
          </span>
          <IconChevron size={18} style={{ color: "var(--faint)" }} />
        </button>
        <button className="row-btn" onClick={() => openLink(CHANNEL_LINK)}>
          <span className="icon-box"><IconTelegram size={20} /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontWeight: 600 }}>Канал сообщества</span>
            <span className="t-meta">Обсуждения и анонсы</span>
          </span>
          <IconChevron size={18} style={{ color: "var(--faint)" }} />
        </button>
      </div>

      <section className="section">
        <h2 className="t-h3" style={{ marginBottom: 10 }}>Оформление</h2>
        <div className="segmented" role="group" aria-label="Тема">
          {THEMES.map((t) => (
            <button key={t.id} aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>{t.label}</button>
          ))}
        </div>
      </section>

      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", marginTop: 40, color: "var(--faint)", fontSize: 13 }}>
        <Mark size={18} color="var(--faint)" /> mntr comm
      </div>

      {about && (
        <>
          <div className="overlay" onClick={() => setAbout(false)} />
          <div className="sheet" role="dialog" aria-label="Как все устроено">
            <div className="sheet-handle" />
            <h2 className="t-h2" style={{ marginBottom: 14 }}>Как здесь все устроено</h2>
            <div style={{ display: "grid", gap: 14 }}>
              {[
                ["Кольцо недели", "Три пройденных урока или статьи за неделю замыкают кольцо. Оно собирается в знак сообщества: каждый материал зажигает следующий узел. С понедельника кольцо начинается заново."],
                ["Серия", "Дни подряд, когда вы прошли хотя бы один материал. Сегодняшний день не сгорает до полуночи."],
                ["Опыт и уровни", "За уроки, курсы, статьи и заметки начисляется опыт. Пять уровней: от новичка до ментора."],
                ["Уроки в Telegram", "Если видео большое, оно откроется в Telegram. Вернитесь в приложение, и оно предложит отметить урок."],
              ].map(([t, d]) => (
                <div key={t}>
                  <div style={{ fontWeight: 650 }}>{t}</div>
                  <p className="t-body" style={{ fontSize: 14, marginTop: 2 }}>{d}</p>
                </div>
              ))}
            </div>
            <button className="btn btn-inverse btn-block" style={{ marginTop: 20 }} onClick={() => setAbout(false)}>Понятно</button>
          </div>
        </>
      )}
    </main>
  );
}
