-- MNTR v12: тексты бонусов приведены в порядок для новой версии. Условия, промокоды и ссылки те же. Безопасно запускать повторно.
update lessons set description = E'Один из лучших магазинов парфюмерии, на мой взгляд: сам там закупаюсь.\n\nhttps://www.instagram.com/ambre_perfumes?igsh=MW9zMjI2aGx1YnZiOQ==\n\nПромокод MENTOR даёт скидку 10%. Можно просто сказать, что вы из Mentor Community.'
where post_message_id = 648 and title = 'Магазин парфюмерии Ambre';
update lessons set description = E'https://www.instagram.com/medical_alternative\n\nУслуги:\n— Хиджама\n— Массаж\n— Прессотерапия\n— Лазерная эпиляция\n\nПромокод MENTOR даёт скидку 10%.'
where post_message_id = 648 and title = 'Наши друзья — Medical Alternative';
update lessons set description = E'https://www.instagram.com/haba.russia\n\nОтличный колдбрю, сам стабильно такой пью. Заказать можно от 10 штук.\n\nПромокод MENTOR даёт скидку 5%.'
where post_message_id = 648 and title = 'Наши друзья и братья — Coldbrew от Haba';
update lessons set description = E'Наши партнёры дают такую скидку всем участникам сообщества.\n\nЖилой комплекс премиум-уровня в Каспийске, с полным консьерж-сервисом.\n\nСайт жилого комплекса https://residence-house.ru\nСайт девелопера https://activdevelop.ru'
where post_message_id = 648 and title = '100к скидка на покупку квартиры в ЖК Резиденция';
update posts set body_own = E'Партнёры FLY дают скидку 10% на все услуги, только для участников сообщества.\n\n— VPN: обход блокировок без рекламы\n— eSIM: интернет в 100+ странах\n— Карты: оплата зарубежных сервисов\n— Оплата телефоном: Apple Pay и Google Pay\n\nhttps://t.me/FlySafeVPN_bot?start=c_makeev_blog'
where message_id = 697 and body_own is null;
