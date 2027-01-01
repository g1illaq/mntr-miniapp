-- MNTR v30: каждые 5 минут база просит приложение проверить себя. О сбоях бот пишет Сафе: /api/cron/watch
create table if not exists app_health (
  name text primary key,                 -- app, files, library
  fails int not null default 0,          -- неудач подряд
  told boolean not null default false,   -- о сбое уже написали (для app: написали, что проверка включена)
  seen_at timestamptz not null default now()
);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table app_health enable row level security;
revoke all on app_health from anon, authenticated;

select cron.schedule('app-watch', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://mntr-miniapp.vercel.app/api/cron/watch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select key from public.app_keys where name = 'sprint_cron')),
    timeout_milliseconds := 55000)
$$);
-- Журнал запусков растёт каждые 5 минут, держим неделю
select cron.schedule('app-watch-clean', '30 1 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
