"use client";
import { useState, type ReactNode } from "react";
import { currentMonth, GOAL_CALL, humanDate, MONTHS, monthNo, TOPICS, type BaseState, type CommunityEvent, type QuestionsState, type StatsState } from "@/lib/community";
import { useCommunityData, useEvents } from "@/lib/community-client";
import { ask } from "@/lib/ask";
import { adminCall, hideLesson } from "@/lib/lesson-upload";
import type { Lesson, LibraryItem } from "@/lib/types";
import { useApp } from "./ctx";
import { Ico } from "./dawn";
import { Mark } from "./Ring";
import { Hidden } from "./Admin";
import { MoveFiles } from "./MoveFiles";
import { MemberStats } from "./Stats";
import { Chips, GoalsPage, Head, isQuiet, Meter, number, PanelIco, PeoplePage, QuestionsPage, RankingPage, Seen, SprintPage, Table, Tiles, TipsPage, Who, type PageIcon, type PeopleFilter } from "./PanelPages";
import { BotPage } from "./BotPage";
import { BroadcastsPage } from "./Broadcasts";
import { FunnelPage } from "./Funnel";
import { GrantsPage } from "./Grants";
import { PaymentsPage } from "./Payments";
import { EventsAdmin } from "./EventsAdmin";
import { LessonOrder } from "./LessonOrder";
import { LessonEditor } from "./LessonEditor";
import { pendingLesson } from "./LessonView";
import { isExtra, lessonName, splitsHomework, teaser } from "@/lib/lesson-parts";
import { plural } from "@/lib/gamification";
import type { TaskSize } from "@/lib/homework";

const groups: [string, [PageIcon, string][]][] = [
  ["Обзор", [["overview", "Сводка"], ["funnel", "Ссылки и продажи"], ["analytics", "Поведение"]]],
  ["Обучение", [["courses", "Курсы"], ["library", "Материалы"], ["events", "Расписание"], ["archive", "Удалённые"]]],
  ["Участники", [["members", "Люди"], ["payments", "Оплаты"], ["grants", "Доступы"], ["rating", "Рейтинг"], ["goals", "Цели"], ["sprint", "Спринт"]]],
  ["Общение", [["mail", "Рассылки"], ["questions", "Вопросы к созвону"], ["tips", "Польза из чата"], ["bot", "Бот"]]],
];
const tabs = groups.flatMap(([, list]) => list);
type Page = PageIcon;
type Only = PeopleFilter | "missing" | "old" | "promo"; // с каким фильтром открыть раздел
type Go = (p: Page, only?: Only) => void;
const topicName = (item: LibraryItem) => TOPICS.find((t) => t.key === item.topic)?.title || "Без темы";
const editorName = (l: Lesson) => (l.parent ? "Файл к уроку" : lessonName(l));
// Файлы урока сразу под ним, даже если их добавили в конец
const inOrder = (i: LibraryItem) => i.lessons.filter((l) => !l.parent).flatMap((l) => [l, ...i.lessons.filter((p) => p.parent === l.key)]);
// Что лежит внутри урока: прежние листы вместе с тем, что добавили в разделе «Домашнее задание»
const inside = (i: LibraryItem, l: Lesson, tasks: Record<number, TaskSize> | null) => {
  const parts = i.lessons.filter((p) => p.parent === l.key), extra = parts.filter(isExtra).length;
  const task = tasks?.[l.lessonId ?? 0], n = parts.length - extra + (task?.files ?? 0);
  const files = (k: number) => `${k} ${plural(k, "файл", "файла", "файлов")}`;
  if (!splitsHomework(i.messageId)) {
    const all = parts.length + (task?.files ?? 0);
    return [!tasks || l.parent ? "" : all ? "Материалы к уроку: " + files(all) : l.kind === "video" ? "Материалов к уроку нет" : "", !l.parent && task?.text ? "Есть комментарий" : ""];
  }
  return [
    // Пока сводка не пришла, число неполное: молчим
    !tasks || l.parent ? "" : n ? "Домашнее задание: " + files(n) : task?.text ? "Домашнее задание: текст" : l.label?.startsWith("Урок") ? "Домашнего задания нет" : "",
    extra ? "К уроку: " + files(extra) : "",
  ];
};
const FORMATS = ["Все", "Видео", "Файлы", "Тексты", "Из чата"];
const missing = (i: LibraryItem) => i.lessons.filter(pendingLesson).length;
const date = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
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
const PERIODS = [["7", "7 дней"], ["30", "30 дней"], ["90", "90 дней"]] as const;
type Period = (typeof PERIODS)[number][0];

function Bars({ title, note, bars }: { title: string; note: string; bars: number[] }) {
  const { today } = useApp().community.state;
  const day = (i: number) => new Date(Date.parse(today + "T12:00:00Z") - (bars.length - 1 - i) * 86400000).toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow", month: "short", day: "numeric" });
  const max = Math.max(...bars), best = bars.lastIndexOf(max), total = bars.reduce((a, b) => a + b, 0), busy = bars.filter(Boolean).length;
  return (
    <section className="m-panel">
      <div className="mn-line"><div><h2>{title}</h2><small>{note}</small></div>{max > 0 && <small>пик {day(best)}, {max}</small>}</div>
      <div className="mn-chart" role="img" aria-label={`${title}: всего ${total}`}>
        {bars.map((n, i) => <div key={i} title={day(i) + ": " + n} className={max > 0 && i === best ? "top" : undefined} style={{ height: Math.max(2, (100 * n) / Math.max(max, 1)) + "%" }} />)}
      </div>
      <div className="mn-line"><small>{day(0)}</small><small>сегодня</small></div>
      <div className="mn-trio">
        <span><small>лучший день</small><b>{max}</b><small>{max > 0 ? day(best) : "пока нет"}</small></span>
        <span><small>в среднем</small><b>{(total / bars.length).toFixed(1).replace(".", ",")}</b><small>в день</small></span>
        <span><small>дней с уроками</small><b>{busy} из {bars.length}</b><small>за период</small></span>
      </div>
    </section>
  );
}

// Первое, что видно в сводке: сколько людей было раньше и сколько пришло после анонса
function Base({ go }: { go: Go }) {
  const { data, failed, load } = useCommunityData<BaseState>("base");
  if (!data) return <section className="m-panel">{failed ? <button className="mn-link" onClick={load}>Участники не загрузились. Повторить</button> : "Считаем участников…"}</section>;
  const { old, promo, chat } = data, before = old.paid + old.unseen, now = before + promo.trial + promo.paid;
  const steps: [string, number][] = [["Бесплатная неделя", promo.trial], ["Оплатили", promo.paid], ["Ушли", promo.left]];
  return (
    <>
      <Tiles list={[
        ["Были на подписке раньше", before, old.unseen ? `из них ${old.unseen} платили до декабря` : "до анонса 7 дней"],
        ["Пришли по ссылке 7 дней", promo.came, "с анонса 31 декабря"],
        ["Всего с доступом сейчас", now, "старые и новые вместе"],
        ["Людей в чате", chat ?? "–", chat ? "по данным Telegram" : "Telegram не ответил"],
      ]} />
      <section className="m-panel">
        <div className="mn-line"><div><h2>Что с теми, кто пришёл по ссылке</h2><small>Всего {promo.came}. Здесь видно, сколько останется после бесплатной недели</small></div></div>
        <div className="mn-trio">{steps.map(([t, n]) => <span key={t}><small>{t}</small><b>{n}</b><small>из {promo.came}</small></span>)}</div>
        <div className="mn-chips" style={{ marginTop: 16 }}><button onClick={() => go("payments", "promo")}>Список новых</button><button onClick={() => go("payments", "old")}>Список старых</button></div>
      </section>
    </>
  );
}

function Summary({ data, events, questions, go, select }: { data: StatsState; events: CommunityEvent[]; questions: number; go: Go; select: (id: number) => void }) {
  const { items, push, community: { state: { today } } } = useApp();
  const [days, setDays] = useState<Period>("30");
  const stats = data.windows?.find((w) => w.days === Number(days));
  const waiting = items.filter(missing).sort((a, b) => missing(b) - missing(a));
  const people = data.members.filter((x) => !x.team), goals = people.filter((x) => x.goal).length;
  const month = MONTHS[monthNo(currentMonth(today).id) - 1].toLowerCase();
  const soon = events.filter((e) => e.date >= today).slice(0, 4);
  const recent = data.members.filter((x) => x.last).sort((a, b) => Date.parse(b.last!) - Date.parse(a.last!)).slice(0, 5);
  const watched = Math.max(1, ...data.courses.map((c) => c.learners));
  const todo: [string, number, Page, Only?][] = [
    ["Уроков ждут загрузки", waiting.reduce((n, i) => n + missing(i), 0), "courses", "missing"],
    ["Вопросов к созвону", questions, "questions"], ["Давно не заходили", people.filter((x) => isQuiet(x, today)).length, "members", "quiet"],
  ];
  return (
    <>
      <Head title="Сводка" note={`За последние ${days} дней, сегодня ${humanDate(today)}`}><Chips list={PERIODS} value={days} set={setDays} /></Head>
      <Base go={go} />
      <Tiles list={[
        ["Заполнили анкету", data.members.length, stats ? `новых за период: ${stats.joined}` : "вместе с командой"],
        ["Активны", stats?.active ?? data.active30, `за ${days} дней`],
        ["Пройдено материалов", stats?.passed ?? data.lessons, "к прошлому периоду", stats && stats.passed - stats.previous],
        [`Цель на ${month}`, `${goals} из ${people.length}`, "поставили участники"],
      ]} />
      <section className="m-panel">
        <div className="mn-line">
          <div><h2>Цели на {month}</h2><small>{today <= GOAL_CALL.until ? `С ${humanDate(GOAL_CALL.from)} по ${humanDate(GOAL_CALL.until)} каждый ставит свою цель` : `Поставили ${goals} из ${people.length}`}</small></div>
          <button className="mn-primary" onClick={() => go("goals", "nogoal")}>Кто без цели</button>
        </div>
        <Meter share={people.length ? goals / people.length : 0} />
      </section>
      <div className="mn-grid">
        <div className="mn-stack">
          {stats && <Bars title="Пройдено по дням" note="Уроки и материалы" bars={stats.bars} />}
          <Table heads={["Кто заходил", "На чём остановился", "Был"]} empty="Активности пока нет" rows={recent.map((x, i) => ({
            key: x.id, open: () => push({ type: "admin", member: x.id }),
            cells: [<Who key="w" x={x} i={i} />, x.stopped ? <span key="s">{x.stopped.title}<small>{x.stopped.item}</small></span> : <small key="s">{x.lessons ? "Все начатые уроки пройдены" : "Уроки ещё не открывал"}</small>, <Seen key="l" x={x} />],
          }))} />
          <Table heads={["Ждут загрузки", "Тема", ">Без файла"]} empty="Нет уроков без записи или файла" rows={waiting.slice(0, 6).map((i) => ({
            key: i.id, open: () => select(i.id), cells: [<b key="t">{i.title}</b>, <small key="n">{topicName(i)}</small>, `${missing(i)} из ${i.lessons.length}`],
          }))} />
        </div>
        <div className="mn-stack">
          <section className="m-panel mn-todo"><h2>Ждёт вас</h2>{todo.map(([t, n, p, f]) => <button key={t} onClick={() => go(p, f)}>{t}<b>{number(n)}</b></button>)}</section>
          <section className="m-panel">
            <h2>Что изучают</h2>
            {data.courses.map((c) => <div key={c.title} className="mn-share"><span>{c.title}<b>{c.learners}</b></span><Meter share={c.learners / watched} /></div>)}
            {!data.courses.length && <p>Пока никто не начал уроки.</p>}
          </section>
          <section className="m-panel">
            <div className="mn-line"><h2>Ближайшее</h2><button className="mn-link" onClick={() => go("events")}>Расписание ›</button></div>
            {soon.map((e) => <div className="mn-row" key={e.id}><span className="mn-badge">{date(e.date)}</span><span>{e.title}<small>{[e.type, e.time].filter(Boolean).join(", ")}</small></span></div>)}
            {!soon.length && <p>Пока нет запланированных событий.</p>}
          </section>
        </div>
      </div>
    </>
  );
}

function Behaviour({ data }: { data: StatsState }) {
  const [days, setDays] = useState<Period>("30");
  const stats = data.windows?.find((w) => w.days === Number(days));
  const started = data.courses.reduce((n, c) => n + c.started, 0), done = data.courses.reduce((n, c) => n + c.done, 0);
  return (
    <>
      <Head title="Поведение" note="Что люди делают внутри приложения"><Chips list={PERIODS} value={days} set={setDays} /></Head>
      <Tiles list={[
        ["Активны", stats?.active ?? data.active30, `за ${days} дней`],
        ["Пройдено материалов", stats?.passed ?? data.lessons, "к прошлому периоду", stats && stats.passed - stats.previous],
        ["Досмотрели", started ? Math.round((done / started) * 100) + " %" : "–", `${done} из ${started} начатых уроков`],
        ["Заметок к урокам", data.notes, "за всё время"],
      ]} />
      {stats && <Bars title="Пройдено по дням" note="Держится ли интерес после созвонов и рассылок" bars={stats.bars} />}
      <div className="mn-grid">
        <Table heads={["Что смотрят", ">Людей", ">Начали уроков", ">Досмотрели"]} empty="Уроки ещё не открывали" rows={data.courses.map((c) => ({ key: c.title, cells: [<b key="t">{c.title}</b>, c.learners, c.started, Math.round((c.done / Math.max(1, c.started)) * 100) + " %"] }))} />
        <Table heads={["Где останавливаются", ">Людей"]} empty="Незаконченных уроков нет" rows={data.stuck.map((x) => ({ key: x.item + x.title, cells: [<span key="t"><b>{x.title}</b><small>{x.item}</small></span>, x.people] }))} />
      </div>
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
    if (hide && !(await ask("Удалить блок и все его уроки?", "Он исчезнет у участников. Вернуть можно в разделе «Удалённые»."))) return;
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
            Удалить блок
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

export function Workspace({ member, account }: { member?: number; account: ReactNode }) {
  const { items, loading, error, reload, pop } = useApp();
  const { data, load, failed } = useCommunityData<StatsState>("stats");
  const { data: tasks, load: loadTasks } = useCommunityData<Record<number, TaskSize>>("homework");
  const { data: questions } = useCommunityData<QuestionsState>("questions");
  const events = useEvents(items), { today } = useApp().community.state;
  const [page, setPage] = useState<Page>("overview"), [people, setPeople] = useState<PeopleFilter>("all"), [came, setCame] = useState<"all" | "old" | "promo">("all");
  const [fresh, renew] = useState(0); // «Обновить» перечитывает и оплаты
  const [collapsed, collapse] = useState(() => typeof window !== "undefined" && window.innerWidth < 1080);
  const asked = questions?.list.filter((q) => q.date >= today).length || 0;
  const [topic, filterTopic] = useState(""),
    [focus, focusBlock] = useState(0),
    [find, search] = useState(""),
    [only, filter] = useState(false),
    [ordering, order] = useState(0); // в каком блоке сейчас переставляют уроки
  const [removing, setRemoving] = useState<string | null>(null), [notice, setNotice] = useState("");
  const [editing, edit] = useState<"settings" | "create" | Lesson | "new" | null>(null);
  const [draft, setDraft] = useState(""); // название нового урока, если его уже знаем
  const [libraryFilter, setLibraryFilter] = useState("Все");
  const top = () => window.scrollTo(0, 0);
  const item = items.find((i) => i.id === focus);
  const go: Go = async (next, only = "all") => {
    if (editing && !(await ask("Закрыть редактор без сохранения?", "Несохранённые изменения пропадут.", "Закрыть"))) return;
    pop();
    edit(null);
    setPage(next);
    const pay = only === "old" || only === "promo";
    setPeople(only === "missing" || pay ? "all" : only);
    setCame(pay ? only : "all");
    // Курсы открываются на одном блоке, материалы и «Ждут загрузки» показывают всё
    const first = next === "courses" && only === "all" ? item || items.find((i) => i.lessons.length) : undefined;
    if (next === "courses" || next === "library") {
      filterTopic(first?.topic || (first ? "other" : ""));
      focusBlock(first?.id || 0);
      search("");
      filter(only === "missing");
    }
    if (window.innerWidth < 760) collapse(true);
    top();
  };
  const select = (id: number) => {
    filterTopic(items.find((i) => i.id === id)?.topic || "");
    focusBlock(id);
    search("");
    filter(false);
    setPage("courses");
    edit(null);
    top();
  };
  const open = (i: LibraryItem, q: NonNullable<typeof editing>, name = "") => {
    setDraft(name);
    focusBlock(i.id);
    edit(q);
    top();
  };
  // Урок прячется, а не стирается: его возвращают в разделе «Удалённые»
  const remove = async (l: Lesson) => {
    if (!(await ask(`Удалить «${l.title}»?`, `${l.parent ? "Файл исчезнет" : "Урок исчезнет"} у участников${l.parent ? "" : " вместе с файлами и домашним заданием"}. Вернуть можно в разделе «Удалённые».`))) return;
    setRemoving(l.key);
    setNotice("");
    try {
      await hideLesson(l);
      await reload();
      setNotice(`«${l.title}» удалён. Вернуть можно в разделе «Удалённые».`);
    } catch {
      setNotice(`«${l.title}» не удалился. Проверьте интернет и попробуйте ещё раз.`);
    }
    setRemoving(null);
    setTimeout(() => setNotice(""), 7000);
  };
  const heading = tabs.find(([id]) => id === page)![1];
  const matches = (text: string) => text.toLowerCase().includes(find.trim().toLowerCase());
  const byTopic = items.filter((i) => !topic || (i.topic || "other") === topic);
  const list = byTopic.filter(
    (i) => (!only || missing(i)) && (matches(i.title) || i.lessons.some((l) => matches(l.title))),
  );
  // Уроки блока в выбранном формате с учётом поиска и «Ждут загрузки»: по ним же считаем числа на кнопках
  const ofFormat = (i: LibraryItem, format: string) => i.lessons.filter((l) =>
    (l.kind === "document" ? "Файлы" : l.kind === "text" ? "Тексты" : "Видео") === format && (!only || pendingLesson(l)) && (matches(l.title) || matches(i.title)));
  const resetFilters = () => { focusBlock(0); search(""); filterTopic(""); filter(false); setLibraryFilter("Все"); };
  const blocks = page === "courses" && focus ? list.filter((i) => i.id === focus) : list;
  const lessons = blocks.flatMap((i) => i.lessons);
  const counters = lessons.filter(pendingLesson).length;
  const refresh = () => {
    void reload();
    load();
    loadTasks();
    renew((n) => n + 1);
  };
  const sub =
    editing === "create"
      ? "Новый блок"
      : editing === "settings"
        ? "Настройки"
        : editing === "new"
          ? "Новый урок"
          : editing
            ? editorName(editing)
            : member
              ? "Карточка участника"
              : "";
  const needsData = ["overview", "analytics", "members", "rating", "goals", "sprint"].includes(page);
  return (
    <div className="mn-office m-view" data-mini={collapsed}>
      <aside>
        <button
          className="mn-brand"
          onClick={() => collapse(!collapsed)}
          aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
          title="Меню"
        >
          <i><Mark size={26} color="#fff" /></i>
          <span>MNTR Community<small>Админка</small></span>
        </button>
        <nav aria-label="Разделы админки">
          {groups.map(([title, list]) => (
            <div key={title}>
              <small>{title}</small>
              {list.map(([key, label]) => (
                <button key={key} aria-label={label} title={label} aria-current={page === key ? "page" : undefined} onClick={() => go(key)}>
                  <PanelIco n={key} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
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
                onClick={async () => {
                  if (await ask("Выйти из редактора без сохранения?", "Несохранённые изменения пропадут.", "Выйти")) {
                    edit(null);
                    top();
                  }
                }}
              >
                ‹ {item.title}
              </button>
              <h1>{editing === "new" ? draft || "Новый урок" : editorName(editing) + " · " + editing.title}</h1>
              <LessonEditor
                item={item}
                lesson={editing === "new" ? undefined : editing}
                name={editing === "new" ? draft : ""}
                onDone={() => {
                  edit(null);
                  filter(false);
                  search("");
                  load();
                  loadTasks();
                  top();
                }}
              />
            </div>
          ) : needsData && !data ? (
            <section className="m-panel">
              {failed ? <button onClick={load}>Не удалось загрузить сводку. Повторить</button> : "Загружаем сводку…"}
            </section>
          ) : page === "overview" && data ? (
            <><MoveFiles /><Summary data={data} events={events} questions={asked} go={go} select={select} /></>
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
                <div className="mn-pick">
                  <label className="mn-look">
                    <Ico n="find" size={17} />
                    <input aria-label="Поиск" type="search" placeholder="Найти блок или урок" value={find} onChange={(e) => { search(e.target.value); focusBlock(0); }} />
                  </label>
                  <select aria-label="Тема" data-on={!!topic || undefined} value={topic} onChange={(e) => { filterTopic(e.target.value); focusBlock(0); }}>
                    <option value="">Все темы ({items.length})</option>
                    {[...TOPICS, ...(items.some((i) => !i.topic) ? [{ key: "other", title: "Без темы" }] : [])].map((t) => (
                      <option key={t.key} value={t.key}>{t.title} ({items.filter((i) => (i.topic || "other") === t.key).length})</option>
                    ))}
                  </select>
                  {page === "courses" && (
                    <select aria-label="Блок" data-on={!!focus || undefined} value={focus} onChange={(e) => { focusBlock(Number(e.target.value)); search(""); filter(false); }}>
                      <option value={0}>Все блоки ({byTopic.length})</option>
                      {[...TOPICS, { key: "other", title: "Без темы" }].map((t) => {
                        const own = byTopic.filter((i) => (i.topic || "other") === t.key);
                        return own.length > 0 && <optgroup key={t.key} label={t.title}>{own.map((i) => <option key={i.id} value={i.id}>{i.title} ({i.lessons.filter((l) => !l.parent).length})</option>)}</optgroup>;
                      })}
                    </select>
                  )}
                </div>
                <div className="mn-chips">
                  {page === "library" && FORMATS.map((f) => {
                    const n = f === "Все" ? 0 : f === "Из чата" ? list.filter((i) => i.fromChat).length : list.reduce((s, i) => s + ofFormat(i, f).length + (!i.lessons.length && f === "Тексты" ? 1 : 0), 0);
                    return <button key={f} aria-pressed={libraryFilter === f} disabled={f !== "Все" && !n && libraryFilter !== f} onClick={() => setLibraryFilter(f)}>{f === "Все" ? "Все форматы" : f}{f !== "Все" && <span>{n}</span>}</button>;
                  })}
                  <button className="mn-wait" aria-pressed={only} onClick={() => { filter(!only); focusBlock(0); }}>Ждут загрузки<span>{byTopic.reduce((s, i) => s + missing(i), 0)}</span></button>
                  {(topic || focus || find || only || (page === "library" && libraryFilter !== "Все")) && <button className="mn-reset" onClick={resetFilters}>Сбросить</button>}
                </div>
              </section>
              {notice && <p role="status" className="mn-notice">{notice}</p>}
              {page === "courses" && (
                <Tiles
                  list={[
                    ["Блоки", blocks.length, "в выбранной программе"],
                    ["Уроки и файлы", lessons.length, "вместе с запланированными"],
                    ["Готовы", lessons.length - counters, "можно открыть"],
                    ["Ждут загрузки", counters, "без записи или файла"],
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
                    onClick={resetFilters}
                  >
                    Сбросить фильтры
                  </button>
                </section>
              ) : page === "library" ? (
                (libraryFilter === "Все" || libraryFilter === "Из чата" ? (
                <Table heads={["Материал", "Тема", "Размещение", ">Готово", ">Изучали"]} rows={blocks.filter((i) => libraryFilter === "Все" || i.fromChat).map((i) => ({
                  key: i.id, open: () => (i.lessons.length ? select(i.id) : open(i, "settings")),
                  cells: [<span key="t"><b>{i.title}</b><small>{!i.lessons.length ? (i.kind === "collection" ? "Пока пусто" : "Статья") : missing(i) ? `ждут загрузки: ${missing(i)}` : "всё загружено"}</small></span>, <small key="n">{topicName(i)}</small>, <span key="p" className="mn-badge">{i.fromChat ? "Из чата" : "Основные"}</span>, i.lessons.length ? `${i.lessons.length - missing(i)} из ${i.lessons.length}` : "–", i.learners],
                }))} />
              ) : (
                <section className="m-panel">
                  {blocks.map((i) => {
                    const rows = ofFormat(i, libraryFilter);
                    if (!i.lessons.length && libraryFilter === "Тексты")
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
              ))) : (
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
                        {ordering !== i.id && i.lessons.some((l) => !l.parent) && (
                          <button className="mn-action" onClick={() => order(i.id)}>
                            Порядок и перенос
                          </button>
                        )}
                        <button className="mn-action" onClick={() => open(i, "settings")}>
                          Настройки
                        </button>
                        <button className="mn-primary" onClick={() => open(i, "new")}>
                          <Ico n="add" size={16} /> Урок
                        </button>
                      </div>
                    </div>
                    {ordering === i.id ? <LessonOrder item={i} onDone={(note) => { order(0); if (note) { setNotice(note); setTimeout(() => setNotice(""), 9000); } }} /> : <div className="m-panel">
                      {!i.lessons.length && <p>{i.subtitle || i.body?.slice(0, 160) || "В блоке пока нет уроков"}</p>}
                      {/* Файлы урока правят внутри урока. Отдельной строкой видно только то, что ждёт загрузки */}
                      {inOrder(i).filter((l) => !l.parent || pendingLesson(l)).map(
                        (l, n) =>
                          (!only || pendingLesson(l)) &&
                          (matches(l.title) || matches(i.title)) && (
                            <div key={l.key}>
                              {l.module && l.module !== inOrder(i).filter((x) => !x.parent || pendingLesson(x))[n - 1]?.module && <h3>{l.module}</h3>}
                              <div className="mn-pair">
                              <button className="mn-row" data-part={!!l.parent || undefined} onClick={() => open(i, l)}>
                                <span className="mn-index">{l.parent ? "" : l.label ? l.label.match(/\d+/)?.[0] ?? "•" : l.position}</span>
                                <span className="mn-grow">
                                  {l.title}
                                  {teaser(l) && <small className="mn-about">{teaser(l)}</small>}
                                  <small>
                                    {[
                                      l.clips?.length ? `${l.clips.length + 1} видео` : "",
                                      l.duration ? Math.ceil(l.duration / 60) + " мин" : "",
                                      data?.completions && !l.parent ? "Прошли " + (data.completions[l.key] || 0) : "",
                                      ...inside(i, l, tasks),
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </small>
                                </span>
                                <span className={"mn-badge " + (pendingLesson(l) ? "warn" : "ok")}>{status(l)}</span>
                                <Ico n="next" size={16} />
                              </button>
                              <button className="mn-bin" title="Удалить" aria-label={`Удалить: ${l.title}`} disabled={!!removing} onClick={() => remove(l)}>
                                <Ico n="bin" size={18} />
                              </button>
                              </div>
                            </div>
                          ),
                      )}
                    </div>}
                  </section>
                ))
              )}
            </>
          ) : page === "analytics" && data ? (
            <Behaviour data={data} />
          ) : page === "members" && data ? (
            <PeoplePage key={people} data={data} start={people} />
          ) : page === "rating" && data ? (
            <RankingPage data={data} />
          ) : page === "goals" && data ? (
            <GoalsPage key={people} data={data} start={people === "nogoal" ? "no" : "all"} />
          ) : page === "sprint" && data ? (
            <SprintPage data={data} />
          ) : page === "payments" ? (
            <PaymentsPage key={fresh} start={came} />
          ) : page === "grants" ? (
            <GrantsPage key={fresh} />
          ) : page === "funnel" ? (
            <FunnelPage key={fresh} />
          ) : page === "mail" ? (
            <BroadcastsPage key={fresh} />
          ) : page === "bot" ? (
            <BotPage key={fresh} />
          ) : page === "questions" ? (
            <QuestionsPage events={events} />
          ) : page === "tips" ? (
            <TipsPage />
          ) : (
            <>
              <h1>{heading}</h1>
              {page === "events" ? <Schedule /> : <Hidden empty />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
