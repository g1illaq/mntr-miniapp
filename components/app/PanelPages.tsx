"use client";
import { useState, type ReactNode } from "react";
import { ask } from "@/lib/ask";
import { ACTIVE_FROM, currentMonth, humanDate, MONTHS, monthNo, PLAN_FROM_HOUR, PLAN_UNTIL_HOUR, REPORT_FROM_HOUR, REPORT_UNTIL_HOUR, PARTS, BOOK_FRESH, CAPS, SPRINT_XP, TIP, type Part, type CommunityEvent, type MemberStat, type QuestionsState, type SprintState, type StatsState, type TipsState } from "@/lib/community";
import { errorText, useCommunityData } from "@/lib/community-client";
import { formatDate, plural, points } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar } from "./dawn";
import { Prose } from "./Prose";

// Разделы браузерной админки в виде таблиц. Данные те же, что в Telegram
const ICONS = {
  overview: <><path className="z" d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19z" /><path d="M9.5 20.5V14h5v6.5" /></>,
  analytics: <><path className="z" d="M4 18l4.5-6 4 3.5L20 6v12.5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18.5z" stroke="none" /><path d="M4 16l4.5-5 4 3.5L20 6M4 20h16" /></>,
  funnel: <><path className="z" d="M4 5h16l-6 7.500V19l-4-2v-4.500z" /><path d="M7 8.500h10" /></>,
  courses: <><path className="z" d="M12 5L2.5 9.5 12 14l9.5-4.5z" /><path d="M6.5 11.700V16c1.5 1.700 3.300 2.5 5.5 2.5s4-.8 5.5-2.5v-4.300M21.5 9.5V15" /></>,
  library: <><path className="z" d="M4 7a2 2 0 012-2h3.5l2 2.5H18a2 2 0 012 2V17a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M8 12.5h8M8 15.5h5" /></>,
  events: <><rect className="z" x="4" y="5" width="16" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4" /></>,
  archive: <><path className="z" d="M3.5 4.5h17V9h-17z" /><path d="M5 9v9.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V9M10 13h4" /></>,
  members: <><circle className="z" cx="9" cy="8" r="3.5" /><path className="z" d="M2.5 19.5c0-3.5 2.800-5.5 6.5-5.5s6.5 2 6.5 5.5z" /><path d="M15.5 4.800a3.5 3.5 0 010 6.400M18 14.5c2.200.8 3.5 2.5 3.5 5" /></>,
  rating: <><path className="z" d="M7 4h10v6a5 5 0 01-10 0z" /><path d="M7 6H3.5c0 3 1.300 4.800 3.800 5M17 6h3.5c0 3-1.300 4.800-3.800 5M12 15v5M8 20h8" /></>,
  payments: <><rect className="z" x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 15h4" /></>,
  grants: <><circle className="z" cx="8" cy="15" r="4.5" /><path d="M11.200 11.800L20 3M16.500 6.500l3 3M14 9l2 2" /></>,
  bot: <><rect className="z" x="4" y="8" width="16" height="11.5" rx="3.5" /><path d="M12 8V4.5M9 13v1.500M15 13v1.500M2 12.500v3M22 12.500v3" /></>,
  mail: <><rect className="z" x="3" y="5.5" width="18" height="13.5" rx="2.500" /><path d="M4 7.500l8 6 8-6" /></>,
  goals: <><path className="z" d="M6 4.5h12l-3 4 3 4H6z" /><path d="M6 3v18" /></>,
  sprint: <><circle className="z" cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 3h5M12 3v3" /></>,
  questions: <><path className="z" d="M12 4c5 0 9 3.200 9 7.5S17 19 12 19c-1 0-2-.1-3-.4L4.5 20.5l.8-3.700C3.900 15.400 3 13.5 3 11.5 3 7.200 7 4 12 4z" /><path d="M10 9.600a2 2 0 113 1.700c-.7.400-1 .8-1 1.5M12 15.5v.1" /></>,
  tips: <path className="z" d="M12 20s-8-4.600-8-10.300A4.5 4.5 0 0112 7a4.5 4.5 0 018 2.700C20 15.400 12 20 12 20z" />,
};
export type PageIcon = keyof typeof ICONS;
export const PanelIco = ({ n }: { n: PageIcon }) => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[n]}</svg>
);

export const number = (n: number) => n.toLocaleString("ru-RU");
export function Tiles({ list }: { list: [name: string, value: number | string, note: string, delta?: number][] }) {
  return (
    <div className="mn-tiles" data-n={list.length}>
      {list.map(([name, value, note, delta]) => (
        <div key={name}>
          <small>{name}</small>
          <span><strong>{typeof value === "number" ? number(value) : value}</strong>{!!delta && <i className={delta > 0 ? "up" : "down"}>{delta > 0 ? "+" : "−"}{number(Math.abs(delta))}</i>}</span>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}
export function Head({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return <div className="mn-line"><div><h1>{title}</h1>{note && <small>{note}</small>}</div>{children && <div className="mn-actions">{children}</div>}</div>;
}
export const Chips = <T extends string>({ list, value, set }: { list: readonly (readonly [T, string])[]; value: T; set: (v: T) => void }) => (
  <div className="mn-chips">{list.map(([k, t]) => <button key={k} aria-pressed={value === k} onClick={() => set(k)}>{t}</button>)}</div>
);
export interface TableRow { key: string | number; cells: ReactNode[]; open?: () => void }
// «>» в начале заголовка: столбец с числами, прижат вправо. Первая ячейка строки, которая открывается, становится кнопкой
export function Table({ heads, rows, empty = "Ничего не найдено" }: { heads: string[]; rows: TableRow[]; empty?: string }) {
  const num = (i: number) => (heads[i].startsWith(">") ? "mn-num" : undefined);
  return (
    <div className="mn-table">
      <table>
        <thead><tr>{heads.map((h, i) => <th key={i} className={num(i)}>{h.replace(">", "")}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} onClick={r.open} data-open={!!r.open || undefined}>
              {r.cells.map((c, i) => <td key={i} className={num(i)}>{i === 0 && r.open ? <button>{c}</button> : c}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={heads.length}><small>{empty}</small></td></tr>}
        </tbody>
      </table>
    </div>
  );
}
export const Meter = ({ share }: { share: number }) => <i className="mn-meter"><i style={{ width: `${Math.min(1, share) * 100}%` }} /></i>;

const DAY = 86400000, QUIET = 10;
const inDay = (at: string | number) => new Date(at).toLocaleDateString("en-CA", { timeZone: "Europe/Moscow" });
export const quietDays = (x: MemberStat, today: string) => (x.last ? Math.round((Date.parse(today) - Date.parse(inDay(x.last))) / DAY) : 999);
export const isQuiet = (x: MemberStat, today: string) => !x.team && quietDays(x, today) >= QUIET;
export function Seen({ x }: { x: MemberStat }) {
  const { today } = useApp().community.state, n = quietDays(x, today);
  const text = n === 999 ? "ещё не был" : n <= 0 ? "сегодня" : n === 1 ? "вчера" : `${n} ${plural(n, "день", "дня", "дней")} назад`;
  return isQuiet(x, today) ? <span className="mn-badge bad">{text}</span> : <small>{text}</small>;
}
export const Who = ({ x, i = 0 }: { x: MemberStat; i?: number }) => (
  <span className="mn-who"><Avatar name={x.name} photo={x.photo} i={i} /><span><b>{x.name}</b><small>{x.team ? "команда" : x.job}</small></span></span>
);
const goalMonth = (today: string) => MONTHS[monthNo(currentMonth(today).id) - 1].toLowerCase();
const crowd = (data: StatsState) => data.members.filter((x) => !x.team);

export type PeopleFilter = "all" | "active" | "quiet" | "nogoal";
export function PeoplePage({ data, start }: { data: StatsState; start: PeopleFilter }) {
  const { push, community: { state: { today } } } = useApp();
  const [only, setOnly] = useState<PeopleFilter>(start), [find, setFind] = useState("");
  const all = crowd(data), quiet = all.filter((x) => isQuiet(x, today)).length;
  const rows = data.members
    .filter((x) => `${x.name} ${x.job} ${x.username}`.toLowerCase().includes(find.trim().toLowerCase()))
    .filter((x) => only === "all" || (only === "active" ? quietDays(x, today) < 7 : only === "quiet" ? isQuiet(x, today) : !x.team && !x.goal))
    .sort((a, b) => b.month - a.month || b.points - a.points);
  return (
    <>
      <Head title="Люди" note="Нажмите на человека, чтобы увидеть уроки, цели и заметки" />
      <Tiles list={[
        ["Всего", data.members.length, "с анкетой, вместе с командой"], ["Заходили за 7 дней", data.active7, "что-то делали в приложении"],
        ["Давно не были", quiet, `${QUIET} дней и больше`], ["Без цели", all.filter((x) => !x.goal).length, `на ${goalMonth(today)}`],
      ]} />
      <Chips value={only} set={setOnly} list={[["all", "Все"], ["active", "Активные"], ["quiet", "Давно не были"], ["nogoal", "Без цели"]]} />
      <input className="mn-find" type="search" aria-label="Поиск человека" placeholder="Имя, профессия или @username" value={find} onChange={(e) => setFind(e.target.value)} />
      <Table heads={["Человек", "Цель", ">Уроков", ">Баллы за месяц", "Был"]} rows={rows.map((x, i) => ({
        key: x.id, open: () => push({ type: "admin", member: x.id }),
        cells: [<Who key="w" x={x} i={i} />, x.goal ? <span key="g">{x.goal}{x.tasks[1] > 0 && <small>{x.tasks[0]} из {x.tasks[1]} задач</small>}</span> : x.team ? "" : <span key="g" className="mn-badge warn">без цели</span>, number(x.lessons), number(x.month), <Seen key="s" x={x} />],
      }))} />
    </>
  );
}

const KEYS = Object.keys(CAPS) as Part[];
export function RankingPage({ data }: { data: StatsState }) {
  const { push } = useApp();
  const [key, setKey] = useState<"month" | "points">("month");
  const list = crowd(data).sort((a, b) => b[key] - a[key]), scored = list.filter((x) => x[key] > 0);
  return (
    <>
      <Head title="Рейтинг" note="Учёба, дело, комьюнити и спринт. Команда в рейтинге не участвует">
        <Chips value={key} set={setKey} list={[["month", "За месяц"], ["points", "За всё время"]]} />
      </Head>
      <Tiles list={[
        ["С баллами", scored.length, `из ${list.length} участников`], ["Начислено", list.reduce((n, x) => n + x[key], 0), key === "month" ? "баллов за месяц" : "баллов за всё время"],
        ["Активный месяц", list.filter((x) => x.month >= ACTIVE_FROM).length, `от ${ACTIVE_FROM} баллов, дают знак`], ["Могут получить книгу", list.filter((x) => x.fresh >= BOOK_FRESH).length, `от ${BOOK_FRESH} новинок за месяц`],
      ]} />
      <Table heads={["Участник", ">Место", ">Баллы", ...KEYS.map((k) => `>${PARTS[k]}`), ...(key === "month" ? [">Рост"] : []), "Был"]} empty="Участников пока нет" rows={list.map((x, i) => ({
        key: x.id, open: () => push({ type: "admin", member: x.id }),
        cells: [<Who key="w" x={x} i={i} />, x[key] ? list.findIndex((y) => y[key] === x[key]) + 1 : "–", <b key="p">{number(x[key])}</b>, ...KEYS.map((k) => number(x.parts[key][k])), ...(key === "month" ? [x.plus > 0 ? `+${number(x.plus)}` : number(x.plus)] : []), <Seen key="s" x={x} />],
      }))} />
    </>
  );
}

export function GoalsPage({ data, start }: { data: StatsState; start: "all" | "no" | "yes" }) {
  const { push, community: { state: { today } } } = useApp();
  const [only, setOnly] = useState(start);
  const all = crowd(data), set = all.filter((x) => x.goal), sum = (i: 0 | 1) => set.reduce((n, x) => n + x.tasks[i], 0);
  return (
    <>
      <Head title="Цели" note={`На ${goalMonth(today)}`} />
      <Tiles list={[["Поставили", set.length, `из ${all.length} участников`], ["Без цели", all.length - set.length, "им стоит напомнить"], ["Задач сделано", `${sum(0)} из ${sum(1)}`, "по всем целям"]]} />
      <Chips value={only} set={setOnly} list={[["all", "Все"], ["no", "Без цели"], ["yes", "С целью"]]} />
      <Table heads={["Участник", "Цель", "Задачи", "Был"]} rows={all.filter((x) => only === "all" || (only === "yes") === !!x.goal).map((x, i) => ({
        key: x.id, open: () => push({ type: "admin", member: x.id }),
        cells: [<Who key="w" x={x} i={i} />, x.goal || <span key="g" className="mn-badge warn">без цели</span>, x.goal ? (x.tasks[1] ? <span key="t" className="mn-tasks">{x.tasks[0]} из {x.tasks[1]}<Meter share={x.tasks[0] / x.tasks[1]} /></span> : <small key="t">не разложена</small>) : "", <Seen key="s" x={x} />],
      }))} />
    </>
  );
}

const Wait = ({ failed, load }: { failed: boolean; load: () => void }) => (
  <section className="m-panel">{failed ? <button className="mn-link" onClick={load}>Не удалось загрузить. Повторить</button> : "Загружаем…"}</section>
);

export function SprintPage({ data }: { data: StatsState }) {
  const { push, community: { state: { today } } } = useApp();
  const { data: s, failed, load } = useCommunityData<SprintState>("sprint");
  if (!s) return <><h1>Спринт</h1><Wait failed={failed} load={load} /></>;
  if (!s.sprint) return <><h1>Спринт</h1><section className="m-panel">Сейчас спринтов в плане нет.</section></>;
  const { title, start, end, length } = s.sprint, left = Math.round((Date.parse(start) - Date.parse(today)) / DAY);
  return (
    <>
      <Head title={title} note={`${humanDate(start)} – ${humanDate(end)}, ${length} ${plural(length, "день", "дня", "дней")}`} />
      <Tiles list={[
        left > 0 ? ["До старта", `${left} ${plural(left, "день", "дня", "дней")}`, humanDate(start)] : ["Участвуют", s.list.length, "записались"],
        ["План утром", `${PLAN_FROM_HOUR}:00 – ${PLAN_UNTIL_HOUR}:00`, s.running ? `сегодня сдали ${data.sprint?.plans ?? 0}` : `+${points(SPRINT_XP.plan)}, по Москве`],
        ["Отчёт вечером", `${REPORT_FROM_HOUR}:00 – ${REPORT_UNTIL_HOUR}:00`, s.running ? `сегодня сдали ${data.sprint?.reports ?? 0}` : `+${points(SPRINT_XP.report)}, по Москве`],
      ]} />
      {s.list.length ? (
        <Table heads={["Участник", ">Место", ">Баллы", ">Дней закрыто"]} rows={s.list.map((x, i) => ({
          key: x.id, open: () => push({ type: "admin", member: x.id }),
          cells: [<span key="w" className="mn-who"><Avatar name={x.name} photo={x.photo} i={i} /><span><b>{x.name}</b>{x.team && <small>команда</small>}</span></span>, x.place ?? "–", number(x.points), x.days],
        }))} />
      ) : <section className="m-panel"><h2>Пока никто не записался</h2><p>Запись откроется {humanDate(s.joinFrom)}. Здесь появится таблица: кто сколько дней закрыл и сколько набрал баллов.</p></section>}
    </>
  );
}

export function QuestionsPage({ events }: { events: CommunityEvent[] }) {
  const { today } = useApp().community.state;
  const { data, failed, load } = useCommunityData<QuestionsState>("questions");
  const [past, setPast] = useState(false);
  const list = data?.list || [], coming = events.filter((e) => e.call && e.date >= today);
  const dates = [...new Set([...coming.slice(0, 1).map((e) => e.date), ...list.map((q) => q.date)])].filter((d) => past || d >= today).sort();
  const old = list.filter((q) => q.date < today).length;
  return (
    <>
      <Head title="Вопросы к созвону" note="Участники оставляют их заранее в календаре" />
      {!data ? <Wait failed={failed} load={load} /> : dates.map((d) => {
        const call = events.find((e) => e.call && e.date === d);
        return (
          <section key={d} className="mn-block">
            <div className="mn-line"><div><h2>{call?.title || "Созвон"}</h2><small>{[humanDate(d), call?.time].filter(Boolean).join(", ")}</small></div></div>
            <Table heads={["Вопрос", "От кого"]} empty="Вопросов пока нет" rows={list.filter((q) => q.date === d).map((q) => ({ key: q.id, cells: [q.text, <small key="n">{q.name || "Участник"}</small>] }))} />
          </section>
        );
      })}
      {data && !dates.length && <section className="m-panel">Ближайший созвон ещё не назначен. Добавьте его в «Расписании».</section>}
      {!past && old > 0 && <button className="mn-link" onClick={() => setPast(true)}>Показать прошедшие: {old}</button>}
    </>
  );
}

export function TipsPage() {
  const { profile } = useApp().community.state;
  const { data, failed, load, send } = useCommunityData<TipsState>("tips");
  const [open, setOpen] = useState(false), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const act = async (body: object, done?: () => void) => {
    setBusy(true); setError("");
    try { await send(body); done?.(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return (
    <>
      <Head title="Польза из чата" note="Мысли и ссылки, которыми делятся участники">
        {profile && !open && <button className="mn-primary" onClick={() => setOpen(true)}>Добавить запись</button>}
      </Head>
      {!profile && <small>Чтобы добавить запись, заполните анкету в миниаппе.</small>}
      {open && (
        <section className="m-panel m-stack">
          <label className="m-f">Новая запись<textarea autoFocus rows={4} maxLength={TIP.max} value={text} placeholder="Мысль, совет, книга или ссылка" onChange={(e) => setText(e.target.value)} /></label>
          <small>Запись увидят все участники, рядом будет ваше имя</small>
          <div className="mn-actions">
            <button className="mn-primary" disabled={busy || text.trim().length < TIP.min} onClick={() => act({ action: "add", text }, () => { setText(""); setOpen(false); })}>{busy ? "Сохраняем…" : "Добавить"}</button>
            <button className="mn-action" onClick={() => setOpen(false)}>Отмена</button>
          </div>
        </section>
      )}
      {error && <small className="m-err" role="alert">{error}</small>}
      {!data ? <Wait failed={failed} load={load} /> : (
        <Table heads={["Запись", "Автор", "Когда", ""]} empty="Записей пока нет" rows={data.map((t) => ({
          key: t.id, cells: [<Prose key="t" text={t.text} />, <small key="a">{t.name}</small>, <small key="d">{formatDate(t.at)}</small>,
            t.can && <button key="x" className="mn-action bad" disabled={busy} onClick={async () => { if (await ask("Удалить запись?", "Вернуть её не получится.")) void act({ action: "delete", id: t.id }); }}>Удалить</button>],
        }))} />
      )}
    </>
  );
}
