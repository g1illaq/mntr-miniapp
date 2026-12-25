-- MNTR v4: девять тем и видео внутри мини-аппа. Безопасно запускать повторно.

alter table posts add column if not exists topic text;                        -- ключ темы из lib/community.ts
alter table posts add column if not exists next_only boolean default false;   -- материал создан в новой версии, в старой не показываем

alter table lessons add column if not exists storage_path text;               -- файл в бакете lessons
alter table lessons add column if not exists video_url text;                  -- видео по ссылке (YouTube, VK Видео, Rutube, Kinescope)

-- Ссылки на видео выдает только сервер, участникам сообщества
drop policy if exists "public_read_lessons" on lessons;
insert into storage.buckets (id, name, public, file_size_limit)
values ('lessons', 'lessons', false, 52428800) on conflict (id) do nothing;

update posts p set topic = t.topic
from (values
  (680, 'foundation'),
  (663, 'goals'),
  (638, 'finance'), (679, 'finance'),
  (660, 'ai'),
  (644, 'learning'), (666, 'learning'),
  (642, 'marketing'), (657, 'marketing'), (658, 'marketing'), (659, 'marketing'), (668, 'marketing'), (696, 'marketing'),
  (690, 'values'), (692, 'values')
) as t(message_id, topic)
where p.message_id = t.message_id and p.topic is null;
