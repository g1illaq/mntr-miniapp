"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { CAPS, currentMonth, goalPace, MONTH_GIFTS, MONTHS, MONTHS_OF, FIRST_MONTH, monthNo, PARTS, type Advice, type RatingRow, type RatingState } from "@/lib/community";
import { useCommunityData } from "@/lib/community-client";
import { formatDate, lessonShare, plural, points } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar, BackButton, m } from "./dawn";
import { Books, PART_KEYS } from "./Points";

export interface PlaceRow { id: number; name: string; photo: string; mine: boolean; team: boolean; place: number | null; points: number }
// Таблица мест, общая для рейтинга активности и спринта. top: баллы лидера, тогда под именем видна полоса
export function Places<T extends PlaceRow>({ list, note, top }: { list: T[]; note: (r: T) => string; top?: number }) {
  return list.map((r, i) => (
    <div key={r.id} className={m(r.mine ? "place own" : "place")}>
      <i>{r.place ?? "·"}</i>
      <Avatar name={r.name} photo={r.photo} i={i} />
      <div>
        <b>{r.name}{r.mine && " (вы)"}</b>
        {top ? <u className={m("run")}><u style={{ width: `${Math.min(100, (r.points / top) * 100)}%` }} /></u> : null}
        <small>{r.team ? `Команда, вне конкурса. ${note(r)}` : note(r)}</small>
      </div>
      <strong>{r.points}</strong>
    </div>
  ));
}
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return <section className={m("panel")}><h2>Не загрузилось</h2><button className={m("link")} onClick={onRetry}>Попробовать ещё раз</button></section>;
}

type Period = keyof RatingState["lists"];
const monthName = (id: string) => MONTHS[monthNo(id) - 1];
// За что набраны баллы, начиная с главного
const did = (r: RatingRow) => PART_KEYS.filter((k) => r[k] > 0).sort((a, b) => r[b] - r[a]).map((k) => `${PARTS[k].toLowerCase()} ${r[k]}`).join(", ");

// Сколько до следующего места или насколько вы впереди
function gapText(list: RatingRow[], own: RatingRow | undefined): string {
  if (!own || own.team) return "Команда вне конкурса";
  const rivals = list.filter((r) => !r.team && r.points > 0);
  const above = rivals.filter((r) => r.points > own.points).at(-1), below = rivals.find((r) => r.points < own.points);
  if (!own.points) return "Запишите цель или пройдите урок, и вы войдёте в таблицу";
  if (above) return `Чтобы подняться выше, нужно ещё ${points(above.points - own.points + 1)}`;
  return below ? `Вы впереди на ${points(own.points - below.points)}` : "Вы впереди";
}

function Common({ data }: { data: RatingState }) {
  const { setTab } = useApp();
  const [period, setPeriod] = useState<Period>("month");
  const list = data.lists[period], own = list.find((r) => r.mine), scored = list.filter((r) => r.points > 0);
  const podium = scored.filter((r) => r.place && r.place <= 3).slice(0, 3), top = scored[0]?.points || 0, idle = data.idle[period];
  return (
    <>
      <div className={m("row")}>
        {([["month", monthName(data.month)], ["prev", monthName(data.prev)], ["all", "За всё время"]] as [Period, string][]).map(([k, t]) => (
          <button key={k} className={m("pill")} aria-pressed={k === period} onClick={() => { haptic("select"); setPeriod(k); }}>{t}</button>
        ))}
      </div>
      {scored.length ? (
        <>
          {podium.length > 1 && (
            <section className={m("panel podium")}>
              {[1, 0, 2].map((i) => podium[i] && (
                <div key={podium[i].id} className={m(`p${i + 1}`)}>
                  <Avatar name={podium[i].name} photo={podium[i].photo} i={i} size="l" />
                  <b className="clamp-2">{podium[i].name}</b>
                  <span><strong>{podium[i].points}</strong><small>{podium[i].place} место</small></span>
                </div>
              ))}
            </section>
          )}
          <section className={m("panel mine")}>
            <span className={m("num")}>{own?.place ?? "–"}</span>
            <div><small>Ваше место</small><b>{gapText(list, own)}</b></div>
          </section>
          <section className={m("panel")}>
            <h2>Кто впереди</h2>
            <Places list={scored} top={top} note={did} />
            {idle > 0 && <small style={{ marginTop: 12 }}>Ещё без баллов: <b style={{ color: "#fff" }}>{idle}</b> {plural(idle, "участник", "участника", "участников")}</small>}
          </section>
        </>
      ) : (
        <section className={m("panel")}>
          <h2>{period === "prev" ? "В этом месяце баллов не было" : "Баллов пока нет"}</h2>
          {period !== "prev" && <><small style={{ margin: "4px 0 14px" }}>Пройдите урок и запишите главную мысль</small><button className={m("main")} onClick={() => setTab("materials")}>К материалам</button></>}
        </section>
      )}
      {(period === "month" || (period === "prev" && data.prev >= FIRST_MONTH)) && (
        <section className={m("panel")}>
          <h2>3 книги за {monthName(period === "month" ? data.month : data.prev).toLowerCase()}</h2>
          <Books month={period === "month" ? data.month : data.prev} who={{
            top: podium[0] ? `${podium.filter((r) => r.place === 1).map((r) => r.name).join(", ")}: ${points(podium[0].points)}` : "",
            rise: data.rise[period] ? `${data.rise[period].name}: ${(period === "month" ? data.month : data.prev) === FIRST_MONTH ? points(data.rise[period].plus) : `+${data.rise[period].plus}`}` : "",
          }} />
        </section>
      )}
    </>
  );
}

function AdviceCard() {
  const { data, failed } = useCommunityData<Advice>("advice");
  if (failed) return null; // показатели ниже полезны и без совета
  return (
    <section className={m("panel advice")} aria-busy={!data}>
      <small>{!data ? "Совет" : data.ai ? "Совет от MNTR AI" : "Что сделать дальше"}</small>
      {data ? (
        <>
          <p>{data.text}</p>
          <ol>{data.steps.map((s, i) => <li key={i}><i>{i + 1}</i><span>{s}</span></li>)}</ol>
          {data.ai && <small>Совет пишет ИИ Claude по вашей цели, задачам, баллам и урокам. Имя и заметки он не получает. Может ошибаться.</small>}
        </>
      ) : <p>Смотрим ваши показатели…</p>}
    </section>
  );
}

function GoalPanel() {
  const { community, push } = useApp();
  const { today, goals, plans } = community.state, month = currentMonth(today).id, goal = goals[month];
  const p = goalPace(plans[month], month, today), late = p.late.length;
  if (!goal || !p.all) {
    return (
      <section className={m("panel")}>
        <h2>{goal || `Цель на ${monthName(month).toLowerCase()}`}</h2>
        <small style={{ margin: "4px 0 14px" }}>{goal ? "Разложите её на задачи, и здесь будет видно, успеваете ли вы" : "Поставьте цель, и здесь будет видно, сколько до неё осталось"}</small>
        <button className={m("main")} onClick={() => push({ type: "goal", step: goal ? 2 : 0 })}>{goal ? "Разложить на задачи" : "Поставить цель"}</button>
      </section>
    );
  }
  const left = p.all - p.done;
  const [big, line] = !left ? [`${p.all} из ${p.all}`, "Все задачи закрыты"]
    : late ? [`−${late}`, `${plural(late, "задача", "задачи", "задач")} позади плана`]
    : [`${p.done} из ${p.all}`, p.started ? "Идёте по плану" : "Месяц ещё не начался"];
  return (
    <section className={m("panel")}>
      <small>Цель на {monthName(month).toLowerCase()}</small>
      <h2>{goal}</h2>
      <div className={m("mine")} style={{ marginTop: 14 }}>
        <span className={m("num")}>{big}</span>
        <div><b>{line}</b><small>{left ? `Осталось задач: ${left}` : "Цель можно отметить достигнутой"}</small></div>
      </div>
      <div className={m("pace")}>
        <i style={{ width: `${(p.done / p.all) * 100}%` }} />
        {p.due > 0 && p.due < p.all && <em style={{ left: `${(p.due / p.all) * 100}%` }} />}
      </div>
      {p.due > 0 && p.due < p.all && <small>Чёрточка показывает, где вы должны быть сегодня: {p.due} из {p.all}</small>}
      {late > 0 && <ul className={m("late")}>{p.late.slice(0, 3).map((t, i) => <li key={i}>{t.text}</li>)}</ul>}
      <button className={m("link")} style={{ marginBottom: -8 }} onClick={() => push({ type: "goal" })}>Открыть план</button>
    </section>
  );
}

const WEEKS = 8, FIRST = 6;
function Own({ data }: { data: RatingState }) {
  const { acts, stats, items, progress, openLesson, push, setTab } = useApp();
  const [all, setAll] = useState(false), [now] = useState(() => Date.now());
  const own = data.lists.month.find((r) => r.mine), mine = own?.points || 0, was = data.mine[data.prev] || 0;
  const weeks = Array.from({ length: WEEKS }, (_, i) => acts.filter((a) => Math.floor((now - a.at.getTime()) / 604800000) === WEEKS - 1 - i).length), max = Math.max(1, ...weeks);
  const open = items.flatMap((item) => item.lessons.map((lesson) => ({ item, lesson, s: progress.lessons[lesson.key] })))
    .filter((x) => x.s?.status === "started").sort((a, b) => Date.parse(b.s.startedAt) - Date.parse(a.s.startedAt));
  const shown = all ? acts : acts.slice(0, FIRST), gift = MONTH_GIFTS.find((g) => g.from > mine);
  return (
    <>
      <AdviceCard />
      <GoalPanel />
      <section className={m("panel")}>
        <h2>{monthName(data.month)} в цифрах</h2>
        <div className={m("met")}>
          <div><strong>{mine}</strong><b>{plural(mine, "балл", "балла", "баллов")}</b><small>{was ? `в прошлом месяце ${was}` : "за месяц"}</small></div>
          <div><strong>{own?.lessons || 0}</strong><b>{plural(own?.lessons || 0, "материал", "материала", "материалов")}</b><small>пройдено за месяц</small></div>
          <div><strong>{own?.notes || 0}</strong><b>{plural(own?.notes || 0, "заметка", "заметки", "заметок")}</b><small>с баллами</small></div>
          <div><strong>{stats.streak}</strong><b>{plural(stats.streak, "день", "дня", "дней")} подряд</b><small>лучшая серия {stats.best}</small></div>
        </div>
        {PART_KEYS.map((k) => <div key={k} className={m("goal")}><span>{PARTS[k]}<em style={{ fontStyle: "normal", flex: "none" }}>{own?.[k] || 0} из {CAPS[k]}</em></span><i><i style={{ width: `${((own?.[k] || 0) / CAPS[k]) * 100}%` }} /></i></div>)}
      </section>
      <section className={m("panel")}>
        <h2>До награды</h2>
        {!gift && <small>Все награды месяца уже ваши</small>}
        {gift && <div className={m("goal")}><span>{gift.title}<em style={{ fontStyle: "normal", flex: "none" }}>ещё {gift.from - mine}</em></span><i><i style={{ width: `${(mine / gift.from) * 100}%` }} /></i></div>}
      </section>
      <section className={m("panel")}>
        <h2>По неделям</h2><small>Сколько материалов пройдено, справа последние 7 дней</small>
        <div className={m("cols")}>{weeks.map((n, i) => <span key={i}>{n}<i style={{ height: 4 + (n / max) * 72 }} /></span>)}</div>
      </section>
      {open.length > 0 && (
        <section className={m("panel")}>
          <h2>Не досмотрено</h2>
          {open.slice(0, 4).map(({ item, lesson, s }) => {
            const share = Math.round(lessonShare(lesson, s) * 100);
            return (
              <button key={lesson.key} className={m("seen")} onClick={() => openLesson(item, lesson)}>
                <strong>{share}%</strong><span><b className="clamp-2">{lesson.title}</b><small>Начали {formatDate(s.startedAt)}</small></span>
              </button>
            );
          })}
        </section>
      )}
      <section className={m("panel")}>
        <h2>Что и когда пройдено</h2>
        {!acts.length && <><small style={{ margin: "4px 0 14px" }}>Здесь появятся уроки и статьи с датами</small><button className={m("main")} onClick={() => setTab("materials")}>К материалам</button></>}
        {shown.map((a) => {
          const item = items.find((i) => i.id === a.itemId), lesson = item?.lessons.find((l) => l.key === a.lessonKey);
          return (
            <button key={a.lessonKey || a.itemId} className={m("seen")} onClick={() => (item && lesson ? openLesson(item, lesson) : push({ type: "item", id: a.itemId }))}>
              <strong className={m("day")}>{a.at.getDate()}<em>{MONTHS_OF[a.at.getMonth()]}</em></strong><span><b className="clamp-2">{a.title}</b>{a.itemTitle !== a.title && <small className="clamp-2">{a.itemTitle}</small>}</span>
            </button>
          );
        })}
        {!all && acts.length > FIRST && <button className={m("link")} onClick={() => setAll(true)}>Показать все: {acts.length}</button>}
      </section>
    </>
  );
}

export function RatingView() {
  const { pop, push } = useApp();
  const { data, failed, load } = useCommunityData<RatingState>("rating");
  const [own, setOwn] = useState(false);
  return (
    <main className={`${m("view")} read`}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Рейтинг<b>активности</b></h1>
      <div className={m("switch")}>
        {([[false, "Общий"], [true, "Мой"]] as const).map(([v, t]) => <button key={t} aria-pressed={own === v} onClick={() => { haptic("select"); setOwn(v); }}>{t}</button>)}
      </div>
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Считаем баллы…</p>)}
      {data && (own ? <Own data={data} /> : <Common data={data} />)}
      {data && (
        <section className={m("panel")}>
          <h2>За что баллы</h2>
          <div className={m("gifts")}>{PART_KEYS.map((k) => <div key={k}><strong>{PARTS[k]}</strong><span>до <b>{CAPS[k]}</b> баллов в месяц</span></div>)}</div>
          <button className={m("pill")} style={{ width: "100%", margin: "6px 0 2px" }} onClick={() => push({ type: "about" })}>Все правила</button>
          <p className={m("rule")}>Участники видят ваше <b>имя и баллы</b>. Цель, ответы, заметки и историю видите <b>вы и команда MNTR</b>.</p>
        </section>
      )}
    </main>
  );
}
