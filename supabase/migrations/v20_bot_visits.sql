-- MNTR v20: кто нажал «Старт» в боте и по какой ссылке. Безопасно запускать повторно.
create table if not exists bot_visits (
  user_id bigint not null,
  source text not null default '', -- метка из ссылки ?start=…; пусто: обычная ссылка
  username text,
  name text not null default '',
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (user_id, source)
);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table bot_visits enable row level security;
revoke all on bot_visits from anon, authenticated;

-- Шаги человека в приложении: open, первый раз открыл; pay, первый раз нажал «Оплатить»
create table if not exists app_steps (
  user_id bigint not null,
  step text not null check (step in ('open', 'pay')),
  at timestamptz not null default now(),
  primary key (user_id, step)
);
alter table app_steps enable row level security;
revoke all on app_steps from anon, authenticated;

-- Названия ссылок, которые Сафа заводит в админке
create table if not exists bot_links (
  source text primary key check (source ~ '^[a-z0-9_-]{1,64}$'),
  title text not null,
  created_at timestamptz not null default now()
);
alter table bot_links enable row level security;
revoke all on bot_links from anon, authenticated;
