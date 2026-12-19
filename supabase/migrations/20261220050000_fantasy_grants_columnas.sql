-- Fantasy/Basket: grants por columna (2026-12-20).
-- Revisado en produccion antes de tocar nada:
-- - fantasy_teams tenia UPDATE de tabla entera para authenticated con
--   policy de dueno: el cliente solo necesita cambiar team_name, pero
--   por PostgREST cualquier usuario con sesion podia ponerse budget
--   o total_points a voluntad en su propio equipo (la policy INSERT
--   si limitaba budget a 100/130 y total_points a 0; el UPDATE no).
-- - fantasy_team_settings igual: INSERT/UPDATE de tabla entera; el
--   cliente solo escribe alineacion/banquillo/capitan/tacticas.
--   updated_at lo dejaba el cliente: ahora lo pone el servidor.
-- - basketball_leaderboard (vista security_invoker sobre
--   basketball_scores, policy solo-dueno) exponia la columna user_id
--   a authenticated. El cliente ya no filtra por ella: la RLS de la
--   tabla base deja solo los records propios.
-- Rollback: grant update/insert de tabla entera a authenticated en
-- fantasy_teams y fantasy_team_settings, grant select (user_id) en
-- basketball_leaderboard y drop del trigger de updated_at.

begin;

-- fantasy_teams: crear equipo (columnas que usa el cliente) y
-- renombrarlo. Presupuesto y puntos solo los mueven las RPC/trigger
-- SECURITY DEFINER del servidor, que no dependen de estos grants.
revoke insert, update on table public.fantasy_teams from authenticated;
grant insert (user_id, competition_slug, team_name, budget, total_points)
  on table public.fantasy_teams to authenticated;
grant update (team_name) on table public.fantasy_teams to authenticated;

-- fantasy_team_settings: solo los ajustes de juego.
revoke insert, update on table public.fantasy_team_settings from authenticated;
grant insert (team_id, formation, lineup_assignments, bench_assignments,
              captain_player_id, tactic_style, tactic_intensity)
  on table public.fantasy_team_settings to authenticated;
grant update (formation, lineup_assignments, bench_assignments,
              captain_player_id, tactic_style, tactic_intensity)
  on table public.fantasy_team_settings to authenticated;

-- updated_at de ajustes: sello del servidor, no del cliente.
create or replace function public.fantasy_team_settings_touch()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function public.fantasy_team_settings_touch()
  from public, anon, authenticated;

drop trigger if exists fantasy_team_settings_touch_updated_at
  on public.fantasy_team_settings;
create trigger fantasy_team_settings_touch_updated_at
  before insert or update on public.fantasy_team_settings
  for each row execute function public.fantasy_team_settings_touch();

-- Records de Basket: sin user_id legible por el cliente.
revoke select (user_id) on table public.basketball_leaderboard
  from authenticated;

commit;
