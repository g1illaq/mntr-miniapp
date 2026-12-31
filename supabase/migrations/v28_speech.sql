-- MNTR v28: курс «Развитие речи, голоса и дикции» в «Целях и планировании» (posts.message_id 1798700000002, уже заведён в базе).
-- Уроки 139–143, 146, 148–150 перенесены в него из Soft Skills (644). Место и отметки «пройден» остались за прежним курсом.
-- Вернуть обратно: shown_in = null
update lessons set shown_in = 1798700000002
where post_message_id = 644 and id in (139,140,141,142,143,146,148,149,150)
  and exists (select 1 from posts where message_id = 1798700000002);
