-- Урок, перенесённый в другой курс. Место и ключ остаются в своём курсе (post_message_id), чтобы отметки «пройден» не съехали;
-- shown_in: message_id курса, в котором урок показываем. Пусто: в своём
alter table lessons add column if not exists shown_in bigint;
