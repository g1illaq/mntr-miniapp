"use client";

import { useApp, type Tab } from "./ctx";
import { Ico, m } from "./dawn";

const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Главная" },
  { id: "calendar", label: "Календарь" },
  { id: "materials", label: "Материалы" },
  { id: "news", label: "Новости" },
  { id: "people", label: "Компетенции" },
  { id: "me", label: "Я" },
];

export function TabBar() {
  const { tab, setTab } = useApp();
  return (
    <nav className={m("nav")} aria-label="Разделы">
      {TABS.map(({ id, label }) => (
        <button key={id} aria-label={label} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
          <Ico n={id} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
