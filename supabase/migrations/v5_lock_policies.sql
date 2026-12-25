-- Приложение пишет в базу только через service role, ему политики не нужны.
-- Убираем правила, по которым писать и читать чужие отметки мог любой с публичным ключом.
-- Чтение posts остается.
drop policy if exists "Service role can insert posts" on public.posts;
drop policy if exists "Service role can update posts" on public.posts;
drop policy if exists "all_checkins" on public.checkins;
drop policy if exists "all_completed" on public.completed_materials;
