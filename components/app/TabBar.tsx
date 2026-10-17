"use client";

import { useApp, type Tab } from "./ctx";
import { IconLibrary, IconPath, IconToday, IconUser } from "./icons";

const TABS: { id: Tab; label: string; Icon: typeof IconToday }[] = [
  { id: "today", label: "Сегодня", Icon: IconToday },
  { id: "library", label: "Библиотека", Icon: IconLibrary },
  { id: "path", label: "Путь", Icon: IconPath },
  { id: "profile", label: "Профиль", Icon: IconUser },
];

export function TabBar() {
  const { tab, setTab } = useApp();
  return (
    <nav className="tabbar" aria-label="Разделы">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} className="tab" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
          <span className="tab-node" />
          <Icon size={23} />
          {label}
        </button>
      ))}
    </nav>
  );
}
