-- MNTR v15: последний совет участнику. Храним, чтобы не спрашивать ИИ при каждом открытии рейтинга. Безопасно запускать повторно.
create table if not exists advice (
  user_id bigint primary key references members(user_id) on delete cascade,
  day date not null,
  facts text not null,              -- отпечаток цели и задач: изменились, значит совет устарел
  tries int not null default 0,     -- сколько раз за день спрашивали ИИ
  body jsonb
);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table advice enable row level security;
revoke all on advice from anon, authenticated;
