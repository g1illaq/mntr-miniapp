-- MNTR v6: рейтинг активности и спринты. Безопасно запускать повторно.

-- Когда заметка впервые набрала нужную длину: по этой дате баллы попадают в свой месяц
alter table lesson_progress add column if not exists note_at timestamptz;
update lesson_progress set note_at = updated_at where note_at is null and length(trim(note)) >= 20;

-- Спринты задаются в lib/community.ts (SPRINTS), здесь только ответы участников
create table if not exists sprint_goals (
  user_id bigint not null references members(user_id) on delete cascade,
  sprint text not null,
  goal text not null,
  plan text not null,                    -- план на 21 день, пишут в первый день
  outcome text,                          -- итог трех недель: done, part, none
  created_at timestamptz not null default now(),
  primary key (user_id, sprint)
);
create table if not exists sprint_days (
  user_id bigint not null references members(user_id) on delete cascade,
  sprint text not null,
  day date not null,
  plan text not null,
  in_time boolean not null default false, -- план на день прислан вовремя
  report text,
  outcome text,                          -- done, part, none
  created_at timestamptz not null default now(),
  primary key (user_id, sprint, day)
);

-- Политик нет намеренно: читает и пишет только сервер приложения
alter table sprint_goals enable row level security;
alter table sprint_days enable row level security;
