"use client";

import { useRef, useState, type FormEvent } from "react";
import type { ProfileForm } from "@/lib/community-client";
import { LIMITS, NOW, SEEK, SHOW, SPHERES, WAYS, type MemberProfile } from "@/lib/community";
import { m } from "./dawn";

type TextKey = keyof typeof LIMITS;
type ListKey = "spheres" | "ways" | "seek" | "show";
const EMPTY: ProfileForm = {
  name: "", city: "", job: "", project: "", question: "", help: "", exp: "", goal: "", now: "",
  spheres: [], ways: [], seek: [], show: ["Telegram"], consent: false,
};
const REQUIRED: (TextKey | "consent")[][] = [["name", "city", "job"], ["question", "help"], [], ["consent"]];

interface Props {
  profile: MemberProfile | null;
  firstName: string;
  username: string;
  step: number;
  setStep: (s: number) => void;
  onBack: () => void;
  onSave: (f: ProfileForm) => void;
}

export function Survey({ profile, firstName, username, step, setStep, onBack, onSave }: Props) {
  const [form, setForm] = useState<ProfileForm>(() => (profile ? { ...EMPTY, ...profile, consent: true } : { ...EMPTY, name: firstName }));
  const [errors, setErrors] = useState<string[]>([]);
  const ref = useRef<HTMLFormElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = REQUIRED[step].filter((k) => (k === "consent" ? !form.consent : !form[k].trim()));
    setErrors(bad);
    if (bad.length) { ref.current?.querySelector<HTMLInputElement>(`[name="${bad[0]}"]`)?.focus(); return; }
    if (step < 3) { setStep(step + 1); window.scrollTo(0, 0); } else onSave(form);
  };

  const field = (k: TextKey, label: string, placeholder: string, required = false, hint = "") => {
    const bad = errors.includes(k);
    return (
      <label key={k} className={m(bad ? "f bad" : "f")}>
        {label}{required && " *"}
        <input name={k} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={placeholder} maxLength={LIMITS[k]} autoComplete="off" aria-invalid={bad || undefined} />
        {bad ? <small className={m("err")}>Заполните это поле</small> : hint && <small>{hint}</small>}
      </label>
    );
  };
  const many = (k: ListKey, label: string, options: string[]) => (
    <fieldset key={k}>
      <legend>{label}</legend>
      <div className={m("chips")}>
        {options.map((x) => (
          <label key={x}>
            <input type="checkbox" name={k} checked={form[k].includes(x)} onChange={(e) => setForm({ ...form, [k]: e.target.checked ? [...form[k], x] : form[k].filter((v) => v !== x) })} />
            {x}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const steps = [
    {
      title: "Давайте знакомиться",
      lead: profile ? "Здесь можно поправить любой ответ." : "Заполните анкету, и приложение откроется. Это займёт пару минут, поля со звёздочкой обязательны.",
      body: <>
        {field("name", "Имя и фамилия", "Как вас называть", true)}
        {field("city", "Город", "Где вы сейчас", true)}
        {field("job", "Профессия", "Кем работаете", true)}
        {field("project", "Проект или компания", "Необязательно")}
        {many("spheres", "Сфера", SPHERES)}
      </>,
    },
    {
      title: "Чем вы полезны",
      lead: "По этой теме вас будут находить участники.",
      body: <>
        {field("question", "В какой теме вы разбираетесь лучше всего?", "Например: продажи, дизайн, ИИ", true)}
        {field("help", "Чем можете помочь?", "Одним предложением", true)}
        {field("exp", "Какой у вас опыт в этой теме?", "Например: 3 года веду рекламу")}
        {many("ways", "Как готовы помогать", WAYS)}
      </>,
    },
    {
      title: "Что нужно вам",
      lead: "Так участникам проще предложить помощь.",
      body: <>
        {many("seek", "Кого или что ищете", SEEK)}
        {field("goal", "Что хотите решить за 3 месяца?", "Одна задача", false, "Участники это не увидят, только команда MNTR")}
        <fieldset>
          <legend>Сейчас вы</legend>
          <div className={m("chips")}>
            {NOW.map((x) => <label key={x}><input type="radio" name="now" checked={form.now === x} onChange={() => setForm({ ...form, now: x })} />{x}</label>)}
          </div>
        </fieldset>
      </>,
    },
    {
      title: "Что видят другие",
      lead: "Имя, профессия и ответы о помощи видны всем участникам. Остальное решаете вы.",
      body: <>
        {many("show", "Показывать ещё", SHOW)}
        <small>
          {username
            ? `Ваш Telegram: @${username}. По нажатию на вашу карточку участник попадёт в этот профиль. Не хотите, снимите отметку.`
            : "В вашем Telegram не задано имя пользователя, поэтому перейти к вам из карточки не получится."}
        </small>
        <div>
          <label className={m("agree")}>
            <input type="checkbox" name="consent" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            <span>Согласен на обработку данных анкеты и на то, чтобы участники комьюнити видели мою карточку. Её можно изменить или удалить.</span>
          </label>
          {errors.includes("consent") && <small className={m("err")} style={{ marginTop: 6 }}>Без согласия карточку не сохранить</small>}
        </div>
      </>,
    },
  ];
  const { title, lead, body } = steps[step];

  return (
    <main className={m("view bare")}>
      <div className={m("steps")}>{step + 1} из 4<span aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? m("on") : undefined} />)}</span></div>
      <div>
        <h1 style={{ fontSize: 30, lineHeight: 1.2, fontWeight: 600, letterSpacing: "-.8px" }}>{title}</h1>
        <p style={{ fontSize: 14, marginTop: 4 }}>{lead}</p>
      </div>
      <form className={m("panel form")} id="survey" ref={ref} noValidate onSubmit={submit}>{body}</form>
      <div className={m("btns")}>
        {(step > 0 || profile) && <button className={m("pill")} type="button" onClick={onBack}>Назад</button>}
        <button className={m("main")} type="submit" form="survey">{step < 3 ? "Дальше" : profile ? "Сохранить" : "Войти в комьюнити"}</button>
      </div>
    </main>
  );
}

export function Welcome({ onOpen }: { onOpen: () => void }) {
  return (
    <main className={m("view bare")}>
      <h1 className={m("big")} style={{ fontSize: 42 }}>Добро<b>пожаловать</b></h1>
      <div className={m("grow")} />
      <section className={m("panel")}>
        <h2>Ваша карточка уже в «Наших компетенциях»</h2>
        <p style={{ fontSize: 14, color: "var(--soft)", margin: "6px 0 16px" }}>Изменить её можно в разделе «Я».</p>
        <button className={m("main")} onClick={onOpen}>Открыть приложение</button>
      </section>
    </main>
  );
}
