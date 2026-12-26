-- MNTR v8: цель месяца на главной, пункты плана в спринте, вопросы к созвону, ссылки на чаты. Безопасно запускать повторно.

-- Личная цель на каждый месяц: {"2027-01": "..."}
alter table members add column if not exists goals jsonb not null default '{}'::jsonb;
-- Пункты плана на день: [{"text": "...", "done": true, "note": "..."}]
alter table sprint_days add column if not exists items jsonb not null default '[]'::jsonb;

create table if not exists call_questions (
  id bigint generated always as identity primary key,
  user_id bigint not null references members(user_id) on delete cascade,
  call_date date not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists call_questions_user on call_questions (user_id, call_date);

-- Ссылки на закрытые чаты держим здесь, а не в коде: код страницы может прочитать кто угодно
create table if not exists chat_links (
  name text primary key,                 -- general, women
  url text not null
);
insert into chat_links (name, url) values ('general', 'https://t.me/c/3797823590/1') on conflict (name) do nothing;

-- Политик нет намеренно: читает и пишет только сервер приложения
alter table call_questions enable row level security;
alter table chat_links enable row level security;
revoke all on call_questions, chat_links from anon, authenticated;

-- Напоминания спринта теперь в момент открытия окна: 9:00 и 21:00 по Москве
select cron.alter_job((select jobid from cron.job where jobname = 'sprint-reminders'), schedule := '0 6,18 * * *');
