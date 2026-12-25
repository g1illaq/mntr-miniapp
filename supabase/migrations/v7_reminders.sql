-- MNTR v7: напоминания спринта в 8:00 и 20:00 по Москве. Кому писать, решает сервер: /api/cron/sprint
-- Перед запуском положите ключ в Vault под именем sprint_cron_key: HMAC-SHA256("cron:sprint") с токеном бота, hex.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('sprint-reminders', '0 5,17 * * *', $$
  select net.http_post(
    url := 'https://mntr-miniapp.vercel.app/api/cron/sprint',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'sprint_cron_key')),
    timeout_milliseconds := 55000)
$$);
