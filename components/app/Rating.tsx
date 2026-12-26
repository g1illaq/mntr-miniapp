"use client";

import { useState } from "react";
import { haptic } from "@/lib/client";
import { MONTH_GIFTS, MONTHS, monthNo, TOP_GIFT, type RatingState } from "@/lib/community";
import { useCommunityData } from "@/lib/community-client";
import { NOTE_MIN, plural, points, XP } from "@/lib/gamification";
import { useApp } from "./ctx";
import { Avatar, BackButton, m } from "./dawn";

export interface PlaceRow { id: number; name: string; photo: string; mine: boolean; team: boolean; place: number | null; points: number }
// Таблица мест, общая для рейтинга активности и спринта
export function Places<T extends PlaceRow>({ list, note }: { list: T[]; note: (r: T) => string }) {
  return list.map((r, i) => (
    <div key={r.id} className={m(r.mine ? "place own" : "place")}>
      <i>{r.place ?? "·"}</i>
      <Avatar name={r.name} photo={r.photo} i={i} />
      <div><b>{r.name}{r.mine && " (вы)"}</b><small>{r.team ? `Команда, вне конкурса. ${note(r)}` : note(r)}</small></div>
      <strong>{r.points}</strong>
    </div>
  ));
}
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return <section className={m("panel")}><h2>Не загрузилось</h2><button className={m("link")} onClick={onRetry}>Попробовать ещё раз</button></section>;
}

type Period = keyof RatingState["lists"];

export function RatingView() {
  const { pop, setTab } = useApp();
  const { data, failed, load } = useCommunityData<RatingState>("rating");
  const [period, setPeriod] = useState<Period>("month");
  const name = (id: string) => MONTHS[monthNo(id) - 1];
  const list = data?.lists[period] || [], own = list.find((r) => r.mine), mine = own?.points || 0;
  const scored = list.filter((r) => r.points > 0);

  return (
    <main className={m("view")}>
      <BackButton onClick={pop} />
      <h1 className={m("big")} style={{ fontSize: 36 }}>Рейтинг<b>активности</b></h1>
      {!data && (failed ? <LoadFailed onRetry={load} /> : <p className={m("panel")}>Считаем баллы…</p>)}
      {data && (
        <>
          <div className={m("row")}>
            {([["month", name(data.month)], ["prev", name(data.prev)], ["all", "За всё время"]] as [Period, string][]).map(([k, t]) => (
              <button key={k} className={m("pill")} aria-pressed={k === period} onClick={() => { haptic("select"); setPeriod(k); }}>{t}</button>
            ))}
          </div>

          <section className={m("panel")}>
            <div className={m("bar")}><h2>{points(mine)}</h2><small>{own?.place ? `Ваше место: ${own.place}` : own?.team ? "Команда вне конкурса" : "Пока без места"}</small></div>
            {period !== "all" && MONTH_GIFTS.map((g) => (
              <div key={g.from} className={m("goal")}>
                <span>{g.title}<em style={{ fontStyle: "normal", flex: "none" }}>{mine >= g.from ? "Получено" : `${mine} из ${g.from}`}</em></span>
                <i><i style={{ width: `${Math.min(100, (mine / g.from) * 100)}%` }} /></i>
                <small>{g.note}</small>
              </div>
            ))}
            {period !== "all" && <div className={m("goal")}><span>{TOP_GIFT.title}<em style={{ fontStyle: "normal", flex: "none" }}>1–{TOP_GIFT.places} место</em></span><small>{TOP_GIFT.note}</small></div>}
          </section>

          <section className={m("panel")} style={{ paddingTop: 8, paddingBottom: 8 }}>
            {scored.length ? (
              <Places list={scored} note={(r) => `${r.lessons} ${plural(r.lessons, "материал", "материала", "материалов")}, ${r.notes} ${plural(r.notes, "заметка", "заметки", "заметок")}`} />
            ) : (
              <div style={{ padding: "10px 0" }}>
                <h2>{period === "prev" ? "В этом месяце баллов не было" : "Баллов пока нет"}</h2>
                {period !== "prev" && <><small style={{ margin: "4px 0 14px" }}>Пройдите урок и запишите главную мысль</small><button className={m("main")} onClick={() => setTab("materials")}>К материалам</button></>}
              </div>
            )}
          </section>

          <section className={m("panel facts")}>
            {([
              ["Урок досмотрен до конца", `+${points(XP.lesson)}`], [`Заметка к пройденному уроку, от ${NOTE_MIN} знаков`, `+${points(XP.note)}`],
              ["Статья прочитана", `+${points(XP.article)}`], ["Курс целиком", `+${points(XP.course)}`],
            ] as const).map(([t, v]) => <div key={t} className={m("bar")}><span style={{ fontSize: 15 }}>{t}</span><b style={{ flex: "none" }}>{v}</b></div>)}
            <small>Месяц начинается с нуля, общий счёт сохраняется. Участники видят ваше имя и баллы. Текст заметок видите вы и команда MNTR.</small>
          </section>
        </>
      )}
    </main>
  );
}
