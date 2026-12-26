-- MNTR v16: «Новости комьюнити». Участник предлагает, видна всем только одобренная. Безопасно запускать повторно.
create table if not exists community_news (
  id bigint generated always as identity primary key,
  user_id bigint not null references members(user_id) on delete cascade,
  text text not null,
  status text not null default 'pending' check (status in ('pending', 'published', 'declined')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists community_news_user on community_news (user_id);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table community_news enable row level security;
revoke all on community_news from anon, authenticated;
