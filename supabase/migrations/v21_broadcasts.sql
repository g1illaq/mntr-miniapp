-- MNTR v21: рассылки через бот. Безопасно запускать повторно.
create table if not exists broadcasts (
  id uuid primary key, -- номер придумывает админка: повтор запроса вторую рассылку не создаст
  text text not null,
  photo text, -- номер картинки в Telegram, сам файл не храним
  button text not null default '' check (button in ('', 'open', 'free')),
  audience text not null,
  created_at timestamptz not null default now()
);
-- Кому уходит рассылка. sending: взяли в работу; если связь оборвалась, второй раз этому человеку не пишем
create table if not exists broadcast_people (
  broadcast_id uuid not null references broadcasts(id) on delete cascade,
  user_id bigint not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  primary key (broadcast_id, user_id)
);
create index if not exists broadcast_people_status on broadcast_people (broadcast_id, status);
create or replace view broadcast_counts with (security_invoker = true) as
  select broadcast_id, status, count(*)::int as n from broadcast_people group by broadcast_id, status;
alter table broadcasts enable row level security;
alter table broadcast_people enable row level security;
revoke all on broadcasts, broadcast_people, broadcast_counts from anon, authenticated;
