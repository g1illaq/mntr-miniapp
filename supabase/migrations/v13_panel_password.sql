-- MNTR v13: вход в админку по паролю. Сам пароль не хранится, только его отпечаток в app_keys. Безопасно запускать повторно.
create table if not exists panel_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table panel_attempts enable row level security;
revoke all on panel_attempts from anon, authenticated;
