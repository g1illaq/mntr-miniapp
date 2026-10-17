-- MNTR mini app v2: уроки из комментариев, прогресс по урокам
-- Run this in Supabase → SQL Editor (безопасно запускать повторно)

alter table posts add column if not exists body text;
alter table posts add column if not exists discussion_msg_id bigint;
alter table posts add column if not exists hidden boolean default false;

-- Уроки: видео/файлы из комментариев под постом или видео прямо в посте канала
create table if not exists lessons (
  id bigserial primary key,
  post_message_id bigint not null,        -- message_id поста канала, к которому относится урок
  source_chat_id bigint not null,         -- откуда взят файл: канал или чат обсуждений
  source_msg_id bigint not null,          -- message_id в source_chat_id
  kind text not null default 'video',     -- video | document
  title text,
  description text,
  file_id text,
  file_unique_id text,
  file_size bigint,
  mime_type text,
  file_name text,
  duration int,
  thumb_url text,
  position int,                           -- ручной порядок; null = по source_msg_id
  hidden boolean default false,
  created_at timestamptz default now(),
  unique (source_chat_id, source_msg_id)
);
create index if not exists lessons_post on lessons(post_message_id);

-- Прогресс по урокам. lesson_key = "<post_message_id>:<номер урока>"
create table if not exists lesson_progress (
  user_id bigint not null,
  lesson_key text not null,
  post_message_id bigint not null,
  status text not null default 'started', -- started | completed
  position_sec int default 0,
  note text,
  started_at timestamptz default now(),
  completed_at timestamptz,
  updated_at timestamptz default now(),
  primary key (user_id, lesson_key)
);
create index if not exists lesson_progress_post on lesson_progress(post_message_id);

alter table lessons enable row level security;
alter table lesson_progress enable row level security;
drop policy if exists "public_read_lessons" on lessons;
create policy "public_read_lessons" on lessons for select using (true);
