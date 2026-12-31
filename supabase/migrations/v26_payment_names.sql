-- MNTR v26: имя покупателя из отчёта Tribute, если у него нет @username. Безопасно запускать повторно.
alter table payments add column if not exists name text not null default '';
