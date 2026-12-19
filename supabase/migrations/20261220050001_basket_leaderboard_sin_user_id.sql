-- Complemento de 20261220050000: el revoke por columna no bastaba
-- porque basketball_leaderboard tenia SELECT de tabla entera para
-- authenticated (has_column_privilege(user_id) seguia true tras
-- aplicar la anterior, verificado en produccion). Se recorta a las
-- columnas que pinta el cliente; la vista es security_invoker y la
-- RLS de basketball_scores deja solo los records del dueno.
-- Rollback: grant select on table public.basketball_leaderboard
-- to authenticated.

begin;

revoke select on table public.basketball_leaderboard from authenticated;
grant select (player_name, mode_seconds, difficulty, score, shots, made, created_at)
  on table public.basketball_leaderboard to authenticated;

commit;
