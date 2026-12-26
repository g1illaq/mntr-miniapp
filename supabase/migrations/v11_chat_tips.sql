-- MNTR v11: «Польза из чата», куда пишут сами участники. Безопасно запускать повторно.
create table if not exists chat_tips (
  id bigint generated always as identity primary key,
  user_id bigint not null references members(user_id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_tips_user on chat_tips (user_id);

-- Политик нет намеренно: читает и пишет только сервер приложения
alter table chat_tips enable row level security;
revoke all on chat_tips from anon, authenticated;

-- Прежний пост «Польза из чата» убираем из новой версии, в старой он остаётся
update posts set hidden = true where message_id = 652 and caption like '%Польза из чата%';
