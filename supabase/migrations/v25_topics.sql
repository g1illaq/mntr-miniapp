-- «Фундамент» и Soft Skills теперь внутри «Целей и планирования», отдельных тем больше нет
update posts set topic = 'goals' where topic in ('foundation', 'learning');
