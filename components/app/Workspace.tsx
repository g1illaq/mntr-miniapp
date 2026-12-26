"use client";
import { useState, type ReactNode } from "react";
import { TOPICS, type StatsState } from "@/lib/community";
import { useCommunityData, useEvents } from "@/lib/community-client";
import { adminCall } from "@/lib/lesson-upload";
import type { Lesson, LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { Ico } from "./dawn";
import { Mark } from "./Ring";
import { Hidden } from "./Admin";
import { MemberStats, Members, Stats } from "./Stats";
import { EventsAdmin } from "./EventsAdmin";
import { News } from "./News";
import { LessonEditor } from "./LessonEditor";
import { pendingLesson } from "./LessonView";

const tabs = [
  ["overview", "Сводка", "home"],
  ["analytics", "Аналитика", "chart"],
  ["courses", "Курсы", "play"],
  ["library", "Материалы", "materials"],
  ["events", "Расписание", "calendar"],
  ["members", "Участники", "people"],
  ["rating", "Рейтинги", "rank"],
  ["news", "Новости", "news"],
  ["archive", "Скрытые", "archive"],
] as const;
type Page = (typeof tabs)[number][0];
const topicName = (item: LibraryItem) => TOPICS.find((t) => t.key === item.topic)?.title || "Без темы";
const missing = (i: LibraryItem) => i.lessons.filter(pendingLesson).length;
const date = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const number = (n: number) => n.toLocaleString("ru-RU");
const status = (l: Lesson) =>
  pendingLesson(l)
    ? l.releaseOn
      ? date(l.releaseOn)
      : l.kind === "document"
        ? "Нет файла"
        : "Без видео"
    : l.kind === "text"
      ? "Текст"
      : l.kind === "document"
        ? "Файл"
        : l.external
          ? "Ссылка"
          : "Видео";
function Tiles({ list }: { list: [string, number, string][] }) {
  return (
    <div className="mn-tiles">
      {list.map(([name, value, note]) => (
        <div key={name}>
          <small>{name}</small>
          <strong>{number(value)}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}

function Summary({ data, go, select }: { data: StatsState; go: (p: Page) => void; select: (id: number) => void }) {
  const { items, community } = useApp();
  const events = useEvents(items)
    .filter((e) => e.date >= community.state.today)
    .slice(0, 4);
  const [days, setDays] = useState(30);
  const stats = data.windows?.find((w) => w.days === days);
  if (!stats) return <Stats />;
  const max = Math.max(...stats.bars, 1);
  const delta = stats.passed - stats.previous;
  const waiting = items.filter(missing).sort((a, b) => missing(b) - missing(a));
  return (
    <>
      <div className="mn-line">
        <h1>Сводка</h1>
        <div className="mn-toggle">
          {[7, 30, 90].map((n, i) => (
            <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>
              {["7 дней", "30 дней", "90 дней"][i]}
            </button>
          ))}
        </div>
      </div>
      <Tiles
        list={[
          ["Участники", data.members.length, "Всего с анкетой"],
          ["Активны", stats.active, "За последние " + days + " дней"],
          ["Новые участники", stats.joined, "Заполнили анкету"],
          ["Пройдено материалов", stats.passed, (delta > 0 ? "+" : "") + delta + " к прошлому периоду"],
        ]}
      />
      <div className="mn-grid">
        <section className="m-panel">
          <h2>Пройдено по дням</h2>
          <small>За последние {days} дней, включая сегодня</small>
          <div className="mn-chart">
            {stats.bars.map((n, i) => {
              const day = new Date(
                Date.parse(community.state.today + "T12:00:00Z") - (days - 1 - i) * 86400000,
              ).toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow", month: "short", day: "numeric" });
              return (
                <div
                  key={i}
                  title={day + " · " + n}
                  style={{ height: Math.max(1, (100 * n) / max) + "%" }}
                  aria-label={day + " · " + n}
                />
              );
            })}
          </div>
          <div className="mn-line">
            <small>{days} дней назад</small>
            <small>Сегодня</small>
          </div>
        </section>
        <section className="m-panel">
          <div className="mn-line">
            <h2>Ближайшие события</h2>
            <button className="mn-link" onClick={() => go("events")}>
              Календарь ›
            </button>
          </div>
          {events.map((e) => (
            <div className="mn-row" key={e.id}>
              <span className="mn-badge">{date(e.date)}</span>
              <span>
                {e.title}
                <small>{[e.type, e.time].filter(Boolean).join(" · ")}</small>
              </span>
            </div>
          ))}
          {!events.length && <p>Пока нет запланированных событий.</p>}
        </section>
      </div>
      <section className="m-panel">
        <div className="mn-line">
          <h2>Ждут загрузки</h2>
          <button className="mn-link" onClick={() => go("library")}>
            Все материалы ›
          </button>
        </div>
        {!waiting.length && <p>Нет уроков без записи или файла.</p>}
        {waiting.slice(0, 5).map((i) => (
          <button className="mn-row" key={i.id} onClick={() => select(i.id)}>
            <span className="mn-grow">
              {i.title}
              <small>{topicName(i)}</small>
            </span>
            <span className="mn-badge warn">
              {missing(i)} из {i.lessons.length}
            </span>
            <Ico n="next" size={16} />
          </button>
        ))}
      </section>
    </>
  );
}

function BlockEditor({
  item,
  topic,
  close,
  select,
}: {
  item?: LibraryItem;
  topic: string;
  close: () => void;
  select: (id: number) => void;
}) {
  const { reload } = useApp();
  const [draft, set] = useState({
    title: item?.title || "",
    topic: item?.topic || topic,
    summary: item?.subtitle || "",
    text: item?.body || "",
    chat: !!item?.fromChat,
    minutes: item?.studyMin?.toString() || "",
  });
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function save(hide = false) {
    if (hide && !confirm("Скрыть блок и его уроки? Вернуть его можно в разделе «Скрытые».")) return;
    wait(true);
    fail("");
    try {
      const result = await adminCall<{ id: number }>(
        item ? "post.update" : "post.create",
        hide ? { id: item!.id, hidden: true } : { ...draft, id: item?.id },
      );
      await reload();
      if (hide) close();
      else select(item?.id || result.id);
    } catch {
      fail("Не удалось сохранить блок. Проверьте заполненные поля и соединение.");
      wait(false);
    }
  }
  return (
    <div className="mn-editor">
      <button className="mn-link" onClick={close}>
        ‹ Назад
      </button>
      <h1>{item ? "Настройки блока" : "Новый блок"}</h1>
      <form
        className="m-panel m-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="m-f">
          Название
          <input
            value={draft.title}
            required
            maxLength={110}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
        </label>
        <label className="m-f">
          Тема
          <select required value={draft.topic} onChange={(e) => set({ ...draft, topic: e.target.value })}>
            <option value="">Выберите тему</option>
            {TOPICS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <label className="m-f">
          Размещение
          <select
            value={draft.chat ? "chat" : "main"}
            onChange={(e) => set({ ...draft, chat: e.target.value === "chat" })}
          >
            <option value="main">Основные материалы</option>
            <option value="chat">Из чата</option>
          </select>
        </label>
        <label className="m-f">
          Краткое описание
          <textarea
            value={draft.summary}
            maxLength={400}
            onChange={(e) => set({ ...draft, summary: e.target.value })}
          />
        </label>
        <label className="m-f">
          Текст и ссылки
          <textarea
            rows={6}
            value={draft.text}
            maxLength={20000}
            onChange={(e) => set({ ...draft, text: e.target.value })}
          />
        </label>
        <label className="m-f">
          Время на освоение, мин
          <input
            type="number"
            min={1}
            max={60000}
            placeholder="По длительности уроков"
            value={draft.minutes}
            onChange={(e) => set({ ...draft, minutes: e.target.value })}
          />
        </label>
        <small>Блок появится в миниаппе сразу. Его можно оставить отдельным материалом или добавить уроки.</small>
        {error && (
          <small role="alert" className="m-err">
            {error}
          </small>
        )}
        <button className="m-main" disabled={busy || !draft.title.trim() || !draft.topic}>
          {busy ? "Сохраняем…" : item ? "Сохранить" : "Создать блок"}
        </button>
        {item && (
          <button type="button" className="m-link" disabled={busy} onClick={() => save(true)}>
            Скрыть блок
          </button>
        )}
      </form>
    </div>
  );
}

function Schedule() {
  const { items } = useApp();
  const planned = items
    .flatMap((i) => i.lessons.filter((l) => pendingLesson(l) && l.releaseOn).map((l) => ({ ...l, block: i.title })))
    .sort((a, b) => a.releaseOn!.localeCompare(b.releaseOn!));
  return (
    <div className="mn-grid">
      <div className="mn-stack">
        <EventsAdmin />
      </div>
      <section className="m-panel">
        <h2>План выхода уроков</h2>
        {!planned.length && <p>В редакторе урока выберите «План» и укажите дату.</p>}
        {planned.map((l) => (
          <div className="mn-row" key={l.key}>
            <span className="mn-badge">{date(l.releaseOn!)}</span>
            <span>
              {l.title}
              <small>{l.block}</small>
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}

function Ranking({ data }: { data: StatsState }) {
  const { push } = useApp();
  const [month, change] = useState(true);
  const key = month ? "month" : "points";
  const list = data.members.filter((x) => !x.team).sort((a, b) => b[key] - a[key]);
  return (
    <section className="m-panel">
      <div className="mn-line">
        <h2>Баллы участников</h2>
        <div className="mn-toggle">
          {["За месяц", "За всё время"].map((n, i) => (
            <button key={n} aria-pressed={month === !i} onClick={() => change(!i)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {list.map((x, i) => (
        <button key={x.id} className="mn-row" onClick={() => push({ type: "admin", member: x.id })}>
          <small>{i + 1}</small>
          <span className="mn-grow">
            {x.name}
            <small>{x.job}</small>
          </span>
          <b>{number(x[key])}</b>
          <Ico n="next" size={16} />
        </button>
      ))}
      {!list.length && <p>Участников пока нет.</p>}
    </section>
  );
}

export function Workspace({ member, account }: { member?: number; account: ReactNode }) {
  const { items, loading, error, reload, pop } = useApp();
  const { data, load, failed } = useCommunityData<StatsState>("stats");
  const [page, setPage] = useState<Page>("overview"),
    [collapsed, collapse] = useState(false);
  const [topic, filterTopic] = useState(""),
    [focus, focusBlock] = useState(0),
    [find, search] = useState(""),
    [only, filter] = useState(false);
  const [editing, edit] = useState<"settings" | "create" | Lesson | "new" | null>(null);
  const [libraryFilter, setLibraryFilter] = useState("Все");
  const top = () => window.scrollTo(0, 0);
  const go = (next: Page) => {
    if (editing && !confirm("Закрыть редактор без сохранения?")) return;
    pop();
    edit(null);
    setPage(next);
    top();
  };
  const select = (id: number) => {
    filterTopic("");
    focusBlock(id);
    search("");
    filter(false);
    setPage("courses");
    edit(null);
    top();
  };
  const open = (i: LibraryItem, q: NonNullable<typeof editing>) => {
    focusBlock(i.id);
    edit(q);
    top();
  };
  const item = items.find((i) => i.id === focus);
  const heading = tabs.find(([id]) => id === page)![1];
  const matches = (text: string) => text.toLowerCase().includes(find.trim().toLowerCase());
  const byTopic = items.filter((i) => !topic || (i.topic || "other") === topic);
  const list = byTopic.filter(
    (i) => (!only || missing(i)) && (matches(i.title) || i.lessons.some((l) => matches(l.title))),
  );
  const blocks = page === "courses" && focus ? list.filter((i) => i.id === focus) : list;
  const lessons = blocks.flatMap((i) => i.lessons);
  const counters = lessons.filter(pendingLesson).length;
  const refresh = () => {
    void reload();
    load();
  };
  const sub =
    editing === "create"
      ? "Новый блок"
      : editing === "settings"
        ? "Настройки"
        : editing === "new"
          ? "Новый урок"
          : editing
            ? "Урок " + editing.position
            : member
              ? "Карточка участника"
              : "";
  const needsData = ["overview", "rating"].includes(page);
  return (
    <div className="mn-office m-view" data-mini={collapsed}>
      <aside>
        <button
          className="mn-brand"
          onClick={() => collapse(!collapsed)}
          aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
          title="Меню"
        >
          <Mark size={34} />
          <span>
            mntr <em>comm</em>
          </span>
        </button>
        <nav aria-label="Разделы админки">
          {tabs.map(([key, label, icon]) => (
            <button
              key={key}
              aria-label={label}
              title={label}
              aria-current={page === key ? "page" : undefined}
              onClick={() => go(key)}
            >
              <Ico n={icon} size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="mn-account">{account}</div>
      </aside>
      <div className="mn-work">
        <header>
          <button onClick={() => go("overview")}>Админка</button>
          <span>/</span>
          <button onClick={() => go(page)}>{heading}</button>
          {sub && (
            <>
              <span>/</span>
              <b>{sub}</b>
            </>
          )}
          <button
            title="Обновить данные"
            aria-label="Обновить данные"
            className="mn-refresh"
            onClick={refresh}
            disabled={!!editing}
          >
            <Ico n="refresh" size={17} />
          </button>
        </header>
        <main>
          {error && (
            <div role="alert" className="m-err">
              {error} <button onClick={refresh}>Повторить</button>
            </div>
          )}
          {member ? (
            <div className="mn-stack">
              <button className="mn-link" onClick={pop}>
                ‹ К списку
              </button>
              <MemberStats id={member} />
            </div>
          ) : editing === "create" || editing === "settings" ? (
            <BlockEditor
              item={editing === "settings" ? item : undefined}
              topic={topic === "other" ? "" : topic}
              close={() => {
                edit(null);
                focusBlock(0);
                top();
              }}
              select={select}
            />
          ) : editing && item ? (
            <div className="mn-editor">
              <button
                className="mn-link"
                onClick={() => {
                  if (confirm("Выйти из редактора без сохранения?")) {
                    edit(null);
                    top();
                  }
                }}
              >
                ‹ {item.title}
              </button>
              <h1>{editing === "new" ? "Новый урок" : "Урок " + editing.position + " · " + editing.title}</h1>
              <LessonEditor
                item={item}
                lesson={editing === "new" ? undefined : editing}
                onDone={() => {
                  edit(null);
                  filter(false);
                  search("");
                  load();
                  top();
                }}
              />
            </div>
          ) : needsData && !data ? (
            <section className="m-panel">
              {failed ? <button onClick={load}>Не удалось загрузить сводку. Повторить</button> : "Загружаем сводку…"}
            </section>
          ) : page === "overview" && data ? (
            <Summary data={data} go={go} select={select} />
          ) : page === "courses" || page === "library" ? (
            <>
              <div className="mn-line">
                <h1>{heading}</h1>
                <button
                  className="mn-primary"
                  onClick={() => {
                    edit("create");
                    top();
                  }}
                >
                  <Ico n="add" size={16} /> Новый блок
                </button>
              </div>
              <section className="m-panel mn-filters">
                <div className="mn-options">
                  <small>Тема</small>
                  <div>
                    {[
                      { key: "", title: "Все темы" },
                      ...TOPICS,
                      ...(items.some((i) => !i.topic) ? [{ key: "other", title: "Без темы" }] : []),
                    ].map((t) => (
                      <button
                        key={t.key}
                        aria-pressed={topic === t.key}
                        onClick={() => {
                          filterTopic(t.key);
                          focusBlock(0);
                        }}
                      >
                        {t.title}{" "}
                        <span>{t.key ? items.filter((i) => (i.topic || "other") === t.key).length : items.length}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {page === "courses" && (
                  <div className="mn-options">
                    <small>Блок</small>
                    <div>
                      <button aria-pressed={!focus} onClick={() => focusBlock(0)}>
                        Все блоки
                      </button>
                      {byTopic.length <= 9 ? (
                        byTopic.map((i) => (
                          <button
                            aria-pressed={focus === i.id}
                            key={i.id}
                            onClick={() => {
                              focusBlock(i.id);
                              search("");
                              filter(false);
                            }}
                          >
                            {i.title} <span>{i.lessons.length}</span>
                          </button>
                        ))
                      ) : (
                        <select
                          aria-label="Выбрать блок"
                          value={focus}
                          onChange={(e) => {
                            focusBlock(Number(e.target.value));
                            search("");
                            filter(false);
                          }}
                        >
                          <option value={0}>Выбрать блок</option>
                          {byTopic.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}
                {page === "library" && (
                  <div className="mn-options">
                    <small>Формат</small>
                    <div>
                      {["Все", "Видео", "Файлы", "Тексты", "Из чата"].map((f) => (
                        <button key={f} onClick={() => setLibraryFilter(f)} aria-pressed={libraryFilter === f}>
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mn-search">
                  <Ico n="find" size={17} />
                  <input
                    aria-label="Поиск"
                    type="search"
                    placeholder="Найти блок или урок"
                    value={find}
                    onChange={(e) => {
                      search(e.target.value);
                      focusBlock(0);
                    }}
                  />
                  <button
                    className="mn-action"
                    aria-pressed={only}
                    onClick={() => {
                      filter(!only);
                      focusBlock(0);
                    }}
                  >
                    Ждут загрузки
                  </button>
                </div>
              </section>
              {page === "courses" && (
                <Tiles
                  list={[
                    ["Блоки", blocks.length, "В выбранной программе"],
                    ["Уроки и файлы", lessons.length, "Включая запланированные"],
                    ["Готовы", lessons.length - counters, "Можно открыть"],
                    ["Ждут загрузки", counters, "Без записи или файла"],
                  ]}
                />
              )}
              {loading ? (
                <p>Загружаем…</p>
              ) : !blocks.length ? (
                <section className="m-panel">
                  Ничего не найдено.{" "}
                  <button
                    className="mn-link"
                    onClick={() => {
                      focusBlock(0);
                      search("");
                      filterTopic("");
                      filter(false);
                    }}
                  >
                    Сбросить фильтры
                  </button>
                </section>
              ) : page === "library" ? (
                <section className="m-panel">
                  <h2>Библиотека</h2>
                  {blocks.map((i) => {
                    const visible = libraryFilter !== "Из чата" || i.fromChat;
                    const test = (kind: string) =>
                      libraryFilter === "Все" ||
                      libraryFilter === "Из чата" ||
                      (kind === "document" ? "Файлы" : kind === "text" ? "Тексты" : "Видео") === libraryFilter;
                    const rows = i.lessons.filter(
                      (l) => test(l.kind) && (!only || pendingLesson(l)) && (matches(l.title) || matches(i.title)),
                    );
                    if (!visible) return null;
                    if (!i.lessons.length && test("text"))
                      return (
                        <button key={i.id} className="mn-row" onClick={() => open(i, "settings")}>
                          <span className="mn-grow">
                            {i.title}
                            <small>{topicName(i)}</small>
                          </span>
                          <span className="mn-badge">Блок</span>
                          <Ico n="next" size={16} />
                        </button>
                      );
                    return rows.map((l) => (
                      <button key={l.key} className="mn-row" onClick={() => open(i, l)}>
                        <span className="mn-grow">
                          {l.title}
                          <small>
                            {topicName(i)} · {i.title}
                          </small>
                        </span>
                        <span className={"mn-badge " + (pendingLesson(l) ? "warn" : "")}>{status(l)}</span>
                        <Ico n="next" size={16} />
                      </button>
                    ));
                  })}
                  <p className="mn-none">По этим фильтрам материалов нет.</p>
                </section>
              ) : (
                blocks.map((i) => (
                  <section key={i.id} className="mn-block">
                    <div className="mn-line">
                      <div>
                        <h2>{i.title}</h2>
                        <small>
                          {topicName(i)} · {i.fromChat ? "Из чата" : "Основные"} · Изучали {i.learners}
                        </small>
                      </div>
                      <div className="mn-actions">
                        <button className="mn-action" onClick={() => open(i, "settings")}>
                          Настройки
                        </button>
                        <button className="mn-primary" onClick={() => open(i, "new")}>
                          <Ico n="add" size={16} /> Урок
                        </button>
                      </div>
                    </div>
                    <div className="m-panel">
                      {!i.lessons.length && <p>{i.subtitle || i.body?.slice(0, 160) || "В блоке пока нет уроков"}</p>}
                      {i.lessons.map(
                        (l, n) =>
                          (!only || pendingLesson(l)) &&
                          (matches(l.title) || matches(i.title)) && (
                            <div key={l.key}>
                              {l.module && l.module !== i.lessons[n - 1]?.module && <h3>{l.module}</h3>}
                              <button className="mn-row" onClick={() => open(i, l)}>
                                <span className="mn-index">{l.position}</span>
                                <span className="mn-grow">
                                  {l.title}
                                  <small>
                                    {[
                                      l.duration ? Math.ceil(l.duration / 60) + " мин" : "",
                                      data?.completions ? "Прошли " + (data.completions[l.key] || 0) : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </small>
                                </span>
                                <span className={"mn-badge " + (pendingLesson(l) ? "warn" : "ok")}>{status(l)}</span>
                                <Ico n="next" size={16} />
                              </button>
                            </div>
                          ),
                      )}
                    </div>
                  </section>
                ))
              )}
            </>
          ) : (
            <>
              <h1>{heading}</h1>
              {page === "analytics" ? (
                <div className="mn-grid">
                  <Stats />
                </div>
              ) : page === "members" ? (
                <Members />
              ) : page === "rating" && data ? (
                <Ranking data={data} />
              ) : page === "events" ? (
                <Schedule />
              ) : page === "news" ? (
                <News panel />
              ) : (
                <Hidden empty />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
