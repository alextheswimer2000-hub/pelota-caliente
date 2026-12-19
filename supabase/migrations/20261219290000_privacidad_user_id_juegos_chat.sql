-- Privacidad juegos/chat (2026-12-19): user_id fuera del alcance anonimo.
-- Revisado en produccion antes de tocar nada:
-- - basketball_scores tenia SELECT para anon y authenticated con politica
--   "Anyone can read basketball leaderboards" (qual true): cualquiera sin
--   sesion podia leer por PostgREST el user_id de cada marca y correlacionar
--   cuentas entre juegos. Ningun cliente lee la tabla directo: las
--   clasificaciones van por RPC security definer (basketball_leaderboard_
--   progress, hall_of_fame, duelos) y los records personales por la vista
--   basketball_leaderboard (security_invoker) filtrando por el propio
--   user_id, asi que basta politica de filas propias para authenticated.
-- - live_chat_messages tenia SELECT de tabla entera para anon: el cliente
--   solo pide id, display_name, message y created_at, pero anon podia pedir
--   tambien user_id. Se recorta a columnas publicas para anon; authenticated
--   conserva la tabla (necesita user_id para marcar/borrar sus mensajes).
-- Rollback: recrear la politica Anyone... en basketball_scores, grant select
-- on basketball_scores to anon y grant select on live_chat_messages to anon.

begin;

drop policy if exists "Anyone can read basketball leaderboards"
  on public.basketball_scores;
drop policy if exists "Users can read own basketball scores"
  on public.basketball_scores;
create policy "Users can read own basketball scores"
  on public.basketball_scores
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
revoke select on table public.basketball_scores from anon;

revoke select on table public.live_chat_messages from anon;
grant select (id, display_name, message, created_at)
  on table public.live_chat_messages to anon;

commit;
