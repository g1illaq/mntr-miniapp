"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, storageGet, storageSet } from "@/lib/client";
import { CAPTION_MAX, plainText, TEXT_MAX, WORKSHOP, type Broadcast, type BroadcastState, type FunnelState } from "@/lib/community";
import { plural } from "@/lib/gamification";
import { useCommunityData } from "@/lib/community-client";
import { m } from "./dawn";
import { Chips, Head, Meter, number } from "./PanelPages";

const DRAFT = "mntr:broadcast", SIDE = 1600;
const ERRORS: Record<string, string> = {
  start: "Бот не смог вам написать. Нажмите «Старт» в @mntrcomm_bot и попробуйте ещё раз",
  telegram: "Telegram не ответил. Попробуйте ещё раз",
  changed: "Число получателей изменилось, пока вы писали. Проверьте его и отправьте ещё раз",
  image: "Эта картинка не открылась. Выберите другую",
  text: "Текст пустой или слишком длинный", key: "Бот не подключён", auth: "Сессия закончилась. Войдите в админку заново",
};
const errorOf = (e: unknown) => ERRORS[(e as Error).message] || "Не получилось. Проверьте интернет и попробуйте ещё раз";
const inPeople = (n: number) => `${number(n)} ${plural(n, "человек", "человека", "человек")}`;
const toPeople = (n: number) => `${number(n)} ${plural(n, "человеку", "людям", "людям")}`;
const when = (at: string) => new Date(at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const bold = (s: string): ReactNode[] => s.split(/\*\*([^*]+)\*\*/).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
const BUTTONS = [["open", "Открыть приложение"], ["free", `${WORKSHOP.days} дней бесплатно`], ["", "Без кнопки"]] as const;

async function post<T>(body: object): Promise<T> {
  const r = await api("/api/community/broadcasts", { method: "POST", body: JSON.stringify(body) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "server");
  return d as T;
}
// Уменьшаем до размера, который Telegram всё равно показывает, и отправляем как JPEG
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), k = Math.min(1, SIDE / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}

interface Draft { text: string; button: Broadcast["button"]; audience: string }
const EMPTY: Draft = { text: "", button: "open", audience: "unpaid" };

function Editor({ first, photo: old, sizes, nameOf, done, close }: { first: Draft; photo: string | null; sizes: Record<string, number>; nameOf: (a: string) => string; done: (s: BroadcastState, id: string) => void; close: () => void }) {
  const [d, setD] = useState(first), [image, setImage] = useState(""), [photo, setPhoto] = useState(old); // photo: номер в Telegram, image: новый файл
  const [tested, setTested] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const id = useRef(""); // один номер на все попытки: повтор после обрыва не создаст вторую рассылку
  const change = (x: Partial<Draft>) => { const n = { ...d, ...x }; setD(n); storageSet(DRAFT, n); setSure(false); setError(""); if ("text" in x || "button" in x) setTested(false); };
  const max = image || photo ? CAPTION_MAX : TEXT_MAX, size = plainText(d.text).trim().length, count = sizes[d.audience] || 0;
  const run = async (name: string, job: () => Promise<void>) => { setBusy(name); setError(""); try { await job(); } catch (e) { setError(errorOf(e)); setSure(false); } setBusy(""); };
  const pick = (file?: File) => file && run("photo", async () => { const x = await shrink(file).catch(() => { throw new Error("image"); }); setImage(x); setPhoto(null); setTested(false); });
  const test = () => run("test", async () => { const r = await post<{ photo: string | null }>({ action: "test", text: d.text, button: d.button, ...(image ? { image } : { photo }) }); setPhoto(r.photo); setTested(true); });
  const start = () => run("start", async () => {
    id.current ||= crypto.randomUUID();
    const s = await post<BroadcastState>({ action: "start", id: id.current, text: d.text, button: d.button, photo, audience: d.audience, count });
    storageSet(DRAFT, EMPTY); done(s, id.current);
  });
  return (
    <>
      <Head title="Новая рассылка" note="Сначала пришлите сообщение себе, потом отправьте людям" />
      <section className="m-panel" style={{ maxWidth: 620 }}>
        <div className={m("stack")}>
          <div><small>Кому</small><Chips value={d.audience} set={(audience) => change({ audience })} list={Object.keys(sizes).map((a) => [a, `${nameOf(a)} · ${number(sizes[a])}`] as const)} /></div>
          <label className={m("f")}>Текст<textarea rows={9} value={d.text} placeholder={"**Завтра созвон в 20:00**\n\nРазберём цели на январь."} onChange={(e) => change({ text: e.target.value })} /></label>
          <small className={size > max ? m("err") : undefined}>Чтобы выделить жирным, поставьте звёздочки: **слово**. Знаков: <b>{number(size)}</b> из {number(max)}{size > max && (image || photo) ? ", с картинкой помещается меньше" : ""}</small>
          <div>
            <small>Картинка, если нужна</small>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image && <img src={image} alt="Картинка рассылки" style={{ display: "block", maxWidth: 260, maxHeight: 260, borderRadius: 14, margin: "8px 0" }} />}
            {!image && photo && <p>Картинка из прошлой рассылки прикреплена</p>}
            <div className="mn-chips">
              <label className={m("pill")} style={{ cursor: "pointer" }}>{image || photo ? "Заменить" : "Выбрать картинку"}<input type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {(image || photo) && <button onClick={() => { setImage(""); setPhoto(null); setTested(false); setSure(false); }}>Убрать</button>}
            </div>
          </div>
          <div><small>Кнопка под сообщением</small><Chips value={d.button} set={(button) => change({ button })} list={BUTTONS} /></div>
          {error && <small className={m("err")} role="alert">{error}</small>}
          {tested && !error && <p role="status">Сообщение пришло вам в <b>@mntrcomm_bot</b>. Проверьте его и отправляйте людям.</p>}
          <div className={m("btns")}>
            <button className={m("pill")} disabled={!!busy} onClick={close}>Назад</button>
            {!tested ? <button className={m("main")} disabled={!!busy || !size || size > max} onClick={test}>{busy === "test" ? "Отправляем…" : "Прислать себе"}</button>
              : <button className={m("main")} disabled={!!busy || !count} onClick={() => (sure ? start() : setSure(true))}>{busy === "start" ? "Готовим…" : !count ? "Получателей нет" : sure ? "Точно отправить? Отменить нельзя" : `Отправить ${toPeople(count)}`}</button>}
          </div>
        </div>
      </section>
    </>
  );
}

// Рассылки через бот. Отправка идёт порциями, пока открыта страница; закрыли: остаток можно дослать
export function BroadcastsPage() {
  const [data, setData] = useState<BroadcastState | null>(null), [failed, setFailed] = useState(false), [error, setError] = useState("");
  const [edit, setEdit] = useState<{ first: Draft; photo: string | null } | null>(null), [running, setRunning] = useState("");
  const links = useCommunityData<FunnelState>("visits").data?.links, live = useRef(true);
  const load = useCallback(() => { api("/api/community/broadcasts").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { setData(d); setFailed(false); }).catch(() => setFailed(true)); }, []);
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, [load]);
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);
  const nameOf = (a: string) => ({ all: "Всем", paid: "С доступом", unpaid: "Без доступа", "s:": "Обычная ссылка", "s:workshop": "Воркшоп" })[a] ?? links?.find((l) => "s:" + l.source === a)?.title ?? a.slice(2);
  const send = async (id: string) => {
    setRunning(id); setError("");
    try {
      while (live.current) {
        const s = await post<BroadcastState>({ action: "send", id });
        setData(s);
        if (!s.list.find((x) => x.id === id)?.left) break;
        if (s.wait) await new Promise((r) => setTimeout(r, s.wait * 1000));
      }
    } catch (e) { setError(errorOf(e)); }
    setRunning("");
  };
  const note = "Сообщения людям через @mntrcomm_bot";
  if (!data) return <><Head title="Рассылки" note={note} /><section className="m-panel">{failed ? <>Рассылки не загрузились. <button className="mn-link" onClick={load}>Повторить</button></> : "Загружаем…"}</section></>;
  if (edit) return <Editor {...edit} sizes={data.sizes} nameOf={nameOf} close={() => { setEdit(null); load(); }} done={(s, id) => { setData(s); setEdit(null); void send(id); }} />;
  return (
    <>
      <Head title="Рассылки" note={note}><button className="mn-primary" disabled={!!running} onClick={() => setEdit({ first: { ...EMPTY, ...storageGet<Partial<Draft>>(DRAFT, {}) }, photo: null })}>Новая рассылка</button></Head>
      <section className="m-panel"><p>Сейчас знаем <b>{inPeople(data.sizes.all || 0)}</b>. Сообщение дойдёт тем, кто нажимал в боте «Старт» и не остановил его.</p></section>
      {error && <p role="alert" className={m("err")}>{error}</p>}
      {!data.list.length && <section className="m-panel"><h2>Рассылок ещё не было</h2><small>Начните с короткого сообщения тем, кто открыл бот и не оплатил</small></section>}
      {data.list.map((x) => {
        const total = x.sent + x.failed + x.left, on = running === x.id;
        return (
          <section key={x.id} className="m-panel">
            <small>{when(x.at)} · {nameOf(x.audience)}{x.photo ? " · с картинкой" : ""}</small>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 150, overflow: "auto", margin: "8px 0 12px" }}>{bold(x.text)}</p>
            {x.left > 0 && <Meter share={(total - x.left) / total} />}
            <p>Дошло: <b>{number(x.sent)}</b> из <b>{number(total)}</b>{x.failed > 0 && <>, не дошло: <b>{number(x.failed)}</b></>}{x.left > 0 && <>, осталось: <b>{number(x.left)}</b></>}</p>
            {on ? <small role="status">Отправляем. Не закрывайте страницу</small> : x.left > 0 ? <button className="mn-primary" disabled={!!running} onClick={() => send(x.id)}>Дослать оставшимся</button>
              : <button className="mn-link" onClick={() => setEdit({ first: { text: x.text, button: x.button, audience: data.sizes[x.audience] === undefined ? "all" : x.audience }, photo: x.photo })}>Написать на её основе</button>}
          </section>
        );
      })}
    </>
  );
}
