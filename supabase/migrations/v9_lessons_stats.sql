-- MNTR v9: описание блоков, даты выхода уроков, просмотренные куски видео, календарь из админки. Безопасно запускать повторно.
alter table lessons add column if not exists release_on date;             -- когда выйдет урок, которого ещё нет
alter table posts add column if not exists title_own text;                -- своё название, описание и текст для новой версии;
alter table posts add column if not exists summary text;                  -- пост канала и старая версия не меняются
alter table posts add column if not exists body_own text;
alter table posts add column if not exists study_min integer;             -- время на освоение, минут
alter table lesson_progress add column if not exists watched jsonb;       -- просмотренные отрезки: [[0,120],[300,360]]

create table if not exists events (
  id bigint generated always as identity primary key,
  date date not null,
  time text not null default '',
  type text not null,
  title text not null,
  note text not null default '',
  url text not null default ''
);
insert into events (date, type, title, note)
select * from (values
  (date '2027-01-07', 'Анонс', 'Открытие месяца', 'Тема и практика января'),
  (date '2027-01-14', 'Эфир', 'Разбор кейсов', 'Спикер уточняется'),
  (date '2027-01-19', 'Урок', 'Урок о мышлении', 'Появится в материалах'),
  (date '2027-01-22', 'Урок', 'Разбор книги', 'Книга уточняется'),
  (date '2027-01-28', 'Общий созвон', 'Созвон комьюнити', 'Итоги месяца и вопросы'),
  (date '2027-02-01', 'Спринт', 'Старт спринта', '21 день: план с 9:00 до 10:00, отчёт с 21:00 до 22:00'),
  (date '2027-02-20', 'Общий созвон', 'Созвон комьюнити', 'Советы и вопросы участников'),
  (date '2027-02-21', 'Спринт', 'Финал спринта', 'Подводим итоги трёх недель')
) v where not exists (select 1 from events);

-- Политик нет намеренно: читает и пишет только сервер приложения
alter table events enable row level security;
revoke all on events from anon, authenticated;

-- Разбор цели месяца: {"2027-01": {"measure": "...", "by": "2027-01-31", "tasks": [{"text": "...", "week": 0, "done": false}]}}
alter table members add column if not exists goal_plans jsonb not null default '{}'::jsonb;
