-- MNTR v14: материалы из чата лежат внутри темы отдельным блоком. Безопасно запускать повторно.
alter table posts add column if not exists from_chat boolean not null default false;
