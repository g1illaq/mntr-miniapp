-- MNTR v18: оплаты из Tribute. Одна строка это одно событие: новая подписка, продление или отмена. Безопасно запускать повторно.
create table if not exists payments (
  event_id bigint primary key, -- Tribute повторяет неудачную отправку с тем же номером
  kind text not null check (kind in ('new', 'renewed', 'cancelled')),
  user_id bigint not null,
  username text,
  subscription text not null default '',
  period text not null default '',
  type text not null default 'regular',
  amount bigint not null default 0, -- в копейках, до комиссии Tribute
  currency text not null default 'rub',
  expires_at timestamptz,
  at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists payments_user on payments (user_id, at desc);
-- Политик нет намеренно: читает и пишет только сервер приложения
alter table payments enable row level security;
revoke all on payments from anon, authenticated;
