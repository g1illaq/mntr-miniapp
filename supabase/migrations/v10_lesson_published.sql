-- MNTR v10: когда урок впервые стало можно открыть. Для блока «Новое» в материалах. Безопасно запускать повторно.
alter table lessons add column if not exists published_at timestamptz; -- пусто: берём дату добавления
