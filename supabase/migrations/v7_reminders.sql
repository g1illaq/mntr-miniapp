-- MNTR v7: напоминания спринта в 8:00 и 20:00 по Москве. Кому писать, решает сервер: /api/cron/sprint
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Ключ, по которому сервер узнает вызов из расписания. Политик нет: таблицу видит только сервер приложения
create table if not exists app_keys (
  name text primary key,
  key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table app_keys enable row level security;
revoke all on app_keys from anon, authenticated;
insert into app_keys (name) values ('sprint_cron') on conflict (name) do nothing;

select cron.schedule('sprint-reminders', '0 5,17 * * *', $$
  select net.http_post(
    url := 'https://mntr-miniapp.vercel.app/api/cron/sprint',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select key from public.app_keys where name = 'sprint_cron')),
    timeout_milliseconds := 55000)
$$);
