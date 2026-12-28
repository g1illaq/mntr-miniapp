-- MNTR v19: доступ, который Сафа выдаёт вручную до выбранной даты. Безопасно запускать повторно.
create table if not exists access_grants (
  id bigint generated always as identity primary key,
  user_id bigint unique, -- если доступ выдан по @username, номер запишется при первом входе человека
  username text unique check (username = lower(username)),
  until date not null, -- последний день доступа включительно, по Москве
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or username is not null)
);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table access_grants enable row level security;
revoke all on access_grants from anon, authenticated;
