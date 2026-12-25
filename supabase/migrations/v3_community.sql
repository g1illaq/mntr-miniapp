-- MNTR mini app v3: анкеты участников и отметки практик
-- Run this in Supabase → SQL Editor (безопасно запускать повторно)

create table if not exists members (
  id bigserial primary key,               -- этот id видят участники; Telegram ID наружу не отдаем
  user_id bigint unique not null,
  username text,
  photo text,
  profile jsonb not null,                 -- ответы анкеты
  done jsonb not null default '{}',       -- {"2027-01": [0, 1]} — закрытые недели по месяцам
  expert boolean not null default false,  -- статус «Эксперт» присваивает команда вручную
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Политик нет намеренно: анкеты доступны только серверу приложения (service role)
alter table members enable row level security;

-- Кому открыта новая версия (/next), пока остальные пользуются старой. Владелец проходит всегда
create table if not exists testers (
  user_id bigint primary key,
  created_at timestamptz default now()
);
alter table testers enable row level security;
