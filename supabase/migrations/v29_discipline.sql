-- MNTR v29: курс «Тотальная самодисциплина» в Soft Skills (posts.message_id 1798700000003, уже заведён в базе).
-- Уроки 155, 157, 158, 159 перенесены в него из «Материалов по Soft Skills» (644), презентация 156 идёт за уроком 155 сама.
-- Раньше назывались «Мини-курс: «Тотальная самодисциплина». Урок №… | …». Вернуть обратно: shown_in = null
update lessons set shown_in = 1798700000003, hidden = false
where post_message_id = 644 and id in (155, 157, 158, 159) and shown_in is null
  and exists (select 1 from posts where message_id = 1798700000003);
