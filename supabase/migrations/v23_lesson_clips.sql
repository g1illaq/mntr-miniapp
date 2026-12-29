-- Второе и следующие видео урока: [{path, name, size, duration}]. Первое лежит в самом уроке, duration урока это сумма всех
alter table lessons add column if not exists clips jsonb;
