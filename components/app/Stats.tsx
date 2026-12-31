"use client";
import { MemberPayments } from "./Payments";

import { useState, type ReactNode } from "react";
import { openLink } from "@/lib/client";
import { currentMonth, goalWeeks, humanDate, monthNo, MONTHS, moscowToday, OUTCOMES, STATUS, type LessonPlace, type MemberDetails, type MemberStat, type StatsState } from "@/lib/community";
import { useCommunityData } from "@/lib/community-client";
import { formatDate, plural, points } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar, Ico, m } from "./dawn";

const people = (n: number) => `${n} ${plural(n, "человек", "человека", "человек")}`;
const monthName = (id: string) => MONTHS[monthNo(id) - 1];
const seen = (at: string | null) => `Активность: ${at ? formatDate(at) : "пока нет"}`;
const DAY = 86400000;

function Empty({ failed, load }: { failed: boolean; load: () => void }) {
  return <section className={m("panel")}>{failed ? <><h2>Не получилось загрузить</h2><button className={m("main")} style={{ marginTop: 12 }} onClick={load}>Повторить</button></> : <p>Считаем…</p>}</section>;
}
const Nums = ({ list }: { list: [number | string, string][] }) => (
  <div className={m("nums")}>{list.map(([n, t]) => <span key={t}><b>{n}</b><small>{t}</small></span>)}</div>
);
const Meter = ({ title, note, share }: { title: string; note: string; share: number }) => (
  <div className={m("goal")}><span><span>{title}</span><span style={{ flex: "none" }}>{note}</span></span><i><i style={{ width: `${share * 100}%` }} /></i></div>
);

const SORTS = [["points", "По баллам"], ["quiet", "Давно не были"], ["fresh", "Недавно были"], ["nogoal", "Без цели"]] as const;
const time = (x: MemberStat) => (x.last ? Date.parse(x.last) : 0);

export function Stats() {
  const { data: s, failed, load } = useCommunityData<StatsState>("stats");
  if (!s) return <Empty failed={failed} load={load} />;
  const max = Math.max(1, ...s.weeks), all = s.members.length;
  return (
    <>
      <section className={m("panel")}>
        <h2>Сообщество</h2>
        <Nums list={[
          [all, plural(all, "участник с анкетой", "участника с анкетой", "участников с анкетой")], [s.active7, "активны за 7 дней"],
          [s.lessons, plural(s.lessons, "материал пройден", "материала пройдено", "материалов пройдено")], [s.goals, `поставили цель на ${monthName(currentMonth(moscowToday()).id).toLowerCase()}`],
          [s.notes, plural(s.notes, "заметка к урокам", "заметки к урокам", "заметок к урокам")], [s.questions, plural(s.questions, "вопрос к созвонам", "вопроса к созвонам", "вопросов к созвонам")],
        ]} />
      </section>
      <section className={m("panel")}>
        <h2>Пройдено по неделям</h2><small>Последние восемь недель, справа текущая</small>
        <div className={m("cols")}>{s.weeks.map((n, i) => <span key={i}>{n}<i style={{ height: 4 + (n / max) * 72 }} /></span>)}</div>
      </section>
      {s.sprint && (
        <section className={m("panel")}>
          <h2>{s.sprint.title}</h2>
          <small>{s.sprint.running ? "Идёт сейчас" : `Старт ${humanDate(s.sprint.start)}`}</small>
          <Nums list={[[s.sprint.people, "записались"], ...(s.sprint.running ? [[s.sprint.plans, "планов сегодня"], [s.sprint.reports, "отчётов сегодня"]] as [number, string][] : [])]} />
        </section>
      )}
      {s.courses.length > 0 && (
        <section className={m("panel")}>
          <h2>Что смотрят</h2><small>Сколько из начатых уроков досмотрели</small>
          {s.courses.map((c) => <Meter key={c.title} title={c.title} note={people(c.learners)} share={c.started ? c.done / c.started : 0} />)}
        </section>
      )}
      {s.stuck.length > 0 && (
        <section className={m("panel facts")} style={{ paddingTop: 18 }}>
          <h2>Где останавливаются</h2>
          {s.stuck.map((x) => <div key={x.item + x.title}><b>{x.title}</b><small>{x.item}, не досмотрели: {people(x.people)}</small></div>)}
        </section>
      )}
    </>
  );
}

export function Members() {
  const { push } = useApp();
  const { data: s, failed, load } = useCommunityData<StatsState>("stats");
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("points"), [query, setQuery] = useState("");
  if (!s) return <Empty failed={failed} load={load} />;
  const list = s.members.filter((x) => `${x.name} ${x.job} ${x.username}`.toLowerCase().includes(query.trim().toLowerCase()) && (sort !== "nogoal" || (!x.goal && !x.team)))
    .sort((a, b) => (sort === "points" ? b.month - a.month || b.points - a.points : sort === "quiet" ? time(a) - time(b) : time(b) - time(a)));
  return (
    <section className={m("panel")}>
      <h2>{s.members.length} {plural(s.members.length, "участник", "участника", "участников")}</h2>
      <small>Нажмите на человека, чтобы увидеть уроки, цели, отчёты и заметки</small>
      <label className={m("f")} style={{ marginTop: 12 }}><input value={query} placeholder="Имя или профессия" aria-label="Поиск участника" onChange={(e) => setQuery(e.target.value)} /></label>
      <div className={m("chips")} style={{ margin: "12px 0 4px" }}>{SORTS.map(([k, t]) => <button key={k} className={m("pill")} aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}</div>
      {list.map((x, i) => (
        <button key={x.id} className={m("item")} onClick={() => push({ type: "admin", member: x.id })}>
          <Avatar name={x.name} photo={x.photo} i={i} />
          <span style={{ flex: 1 }}>
            <b>{x.name}{x.team && " (команда)"}</b>
            <small>{seen(x.last)}, {points(x.month)} за месяц</small>
            <small>{x.stopped ? `Остановка: ${x.stopped.title}${x.stopped.share ? `, ${x.stopped.share}%` : ""}` : x.lessons ? "Все начатые уроки пройдены" : "Уроки ещё не открыты"}</small>
            {x.goal && <small>Цель: {x.goal}{x.tasks[1] > 0 && `, задач ${x.tasks[0]} из ${x.tasks[1]}`}</small>}
          </span>
          <Ico n="next" size={20} />
        </button>
      ))}
      {!list.length && <small style={{ marginTop: 12 }}>Никого не нашли</small>}
    </section>
  );
}

function Block({ title, empty, children }: { title: string; empty?: string | false; children?: ReactNode }) {
  return <section className={m("panel")}><h2>{title}</h2>{empty ? <small style={{ marginTop: 6 }}>{empty}</small> : children}</section>;
}
const where = (p: LessonPlace) => `${p.item}, ${p.position.toLowerCase()}`;
const FIRST = 5; // длинные списки сначала показываем коротко
function Notes<T>({ list, row }: { list: T[]; row: (x: T, i: number) => ReactNode }) {
  const [all, setAll] = useState(false);
  return <>{(all ? list : list.slice(0, FIRST)).map(row)}{!all && list.length > FIRST && <button className={m("link")} onClick={() => setAll(true)}>Показать все: {list.length}</button>}</>;
}

export function MemberStats({ id }: { id: number }) {
  const { today } = useApp().community.state;
  const { data: x, failed, load } = useCommunityData<MemberDetails>(`stats?id=${id}`);
  if (!x) return <Empty failed={failed} load={load} />;
  const quiet = x.last && !x.team ? Math.round((Date.parse(today) - Date.parse(new Date(x.last).toLocaleDateString("en-CA", { timeZone: "Europe/Moscow" }))) / DAY) : 0;
  const p = x.profile;
  const facts: [string, string][] = ([
    ["Хочет решить за 3 месяца", p.goal], ["Главный вопрос", p.question], ["Чем поможет", p.help], ["Опыт", p.exp],
    ["Проект", p.project], ["Ищет", p.seek.join(", ")], ["Сейчас", p.now], ["Сферы", p.spheres.join(", ")],
  ] as [string, string][]).filter(([, v]) => v);
  const plans = Object.keys(x.goals).sort().reverse();
  return (
    <>
      <section className={m("panel")}>
        <div className={m("who")}>
          <Avatar name={x.name} photo={x.photo} size="l" />
          <span><h1 style={{ fontSize: 22, lineHeight: 1.25, fontWeight: 600, overflowWrap: "anywhere" }}>{x.name}</h1><small>{[p.job, p.city, STATUS[x.level]].filter(Boolean).join(", ")}</small></span>
        </div>
        <small style={{ marginTop: 12 }}>{seen(x.last)}{x.joined && `, анкета с ${formatDate(x.joined)}`}</small>
        {quiet >= 7 && <small className={m("err")}>Нет активности {quiet} {plural(quiet, "день", "дня", "дней")}</small>}
        <Nums list={[[x.month, "баллов за месяц"], [x.points, "баллов всего"], [x.lessons, plural(x.lessons, "урок пройден", "урока пройдено", "уроков пройдено")], [x.notes, plural(x.notes, "заметка", "заметки", "заметок")]]} />
        {x.username && <button className={m("pill")} style={{ marginTop: 14, width: "100%" }} onClick={() => openLink(`https://t.me/${x.username}`)}>Написать @{x.username}</button>}
      </section>

      <Block title="Подписка"><MemberPayments id={id} /></Block>

      <Block title="Остановка в уроках" empty={!x.open.length && "Незаконченных уроков нет"}>
        <Notes list={x.open} row={(l) => <Meter key={l.item + l.position + l.title} title={`${l.title}. ${where(l)}`} note={`${l.share}%, ${formatDate(l.at)}`} share={l.share / 100} />} />
      </Block>

      <Block title="Цели и задачи" empty={!plans.length && "Целей пока нет"}>
        {plans.map((month) => {
          const plan = x.plans[month], done = plan?.tasks.filter((t) => t.done).length || 0;
          return (
            <div key={month} className={m("note")}>
              <small>{monthName(month)}{plan?.tasks.length ? `, сделано ${done} из ${plan.tasks.length}` : ", на задачи не разложена"}</small>
              <b style={{ fontWeight: 600 }}>{x.goals[month]}</b>
              {plan?.measure && <small>Достигнута, когда: {plan.measure}{plan.by && `, до ${humanDate(plan.by)}`}</small>}
              {plan && goalWeeks(month).map((w, i) => plan.tasks.some((t) => t.week === i) && (
                <div key={w} style={{ marginTop: 10 }}><small>{i + 1} неделя</small>
                  <ul className={m("list")} style={{ marginTop: 6 }}>{plan.tasks.filter((t) => t.week === i).map((t, n) => <li key={n}><i className={m(t.done ? "tick on" : "tick")}>{t.done && <Ico n="ok" size={16} />}</i><span>{t.text}</span></li>)}</ul>
                </div>
              ))}
              {plan?.review && <div style={{ marginTop: 10 }}><small>Итог месяца: {OUTCOMES.find((o) => o.key === plan.review!.outcome)?.label.toLowerCase()}</small><p>{plan.review.text}</p></div>}
            </div>
          );
        })}
      </Block>

      {Object.values(x.plans).some((p) => Object.keys(p.answers || {}).length) && (
        <Block title="Ответы к практикам">
          {Object.keys(x.plans).sort().reverse().flatMap((month) => Object.entries(x.plans[month].answers || {}).map(([week, a]) => (
            <div key={month + week} className={m("note")}><small>{monthName(month)}, неделя {Number(week) + 1}, {formatDate(a.at)}</small><p>{a.text}</p></div>
          )))}
        </Block>
      )}

      {x.sprints.map((s) => (
        <Block key={s.title} title={s.title}>
          <small>{points(s.points)}{s.outcome && `, итог: ${OUTCOMES.find((o) => o.key === s.outcome)?.label.toLowerCase()}`}</small>
          <div className={m("note")}><small>Цель спринта</small><p>{s.goal}</p>{s.weeks.filter(Boolean).map((w, i) => <small key={i}>{i + 1} неделя: {w}</small>)}</div>
          <Notes list={[...s.days].reverse().filter((d) => d.items.length || d.comment || d.plan === "miss" || d.report === "miss")} row={(d) => (
            <div key={d.day} className={m("note")}>
              <small>{humanDate(d.day)}, {points(d.points)}{d.plan === "miss" && ", без плана"}{d.report === "miss" && ", без отчёта"}</small>
              {d.items.length > 0 && <ul className={m("list")} style={{ marginTop: 6 }}>{d.items.map((t, n) => <li key={n}><i className={m(t.done ? "tick on" : "tick")}>{t.done && <Ico n="ok" size={16} />}</i><span>{t.text}{t.note && <small>{t.note}</small>}</span></li>)}</ul>}
              {d.comment && <p>{d.comment}</p>}
            </div>
          )} />
        </Block>
      ))}

      <Block title="Заметки к урокам" empty={!x.written.length && "Заметок пока нет"}>
        <Notes list={x.written} row={(n) => <div key={n.item + n.position + n.title} className={m("note")}><small>{n.title}. {where(n)}, {formatDate(n.at)}</small><p>{n.text}</p></div>} />
      </Block>
      {x.questions.length > 0 && <Block title="Вопросы к созвонам">{x.questions.map((q, i) => <div key={i} className={m("note")}><small>К созвону {humanDate(q.date)}</small><p>{q.text}</p></div>)}</Block>}
      {x.courses.length > 0 && <Block title="Курсы">{x.courses.map((c) => <Meter key={c.title} title={c.title} note={`${c.done} из ${c.total}`} share={c.total ? c.done / c.total : 0} />)}</Block>}
      {x.done.length > 0 && <Block title="Пройденные уроки"><Notes list={x.done} row={(l) => <div key={l.item + l.position + l.title} className={m("note")}><b style={{ fontWeight: 600 }}>{l.title}</b><small>{where(l)}, {formatDate(l.at)}</small></div>} /></Block>}
      {x.months.length > 0 && <Block title="Баллы по месяцам">{x.months.map((r) => <div key={r.month} className={m("bar note")}><span>{monthName(r.month)}</span><b>{r.points}</b></div>)}</Block>}
      <section className={m("panel facts")} style={{ paddingTop: 18 }}><h2>Анкета</h2>{facts.map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}</section>
    </>
  );
}
