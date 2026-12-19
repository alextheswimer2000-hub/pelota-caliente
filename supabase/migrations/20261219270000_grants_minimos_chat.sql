-- Grants minimos para anon/authenticated (auditoria 2026-12-19).
-- Problema: los default privileges concedian ALL (incl. TRUNCATE/TRIGGER/
-- REFERENCES/MAINTAIN) a anon y authenticated en cada tabla nueva; RLS era
-- la unica barrera y TRUNCATE ni siquiera pasa por RLS.
-- Esta migracion no toca politicas RLS, datos ni service_role: revoca todo
-- a cliente y re-concede solo lectura acorde a las politicas existentes y
-- la escritura directa que el cliente usa de verdad (el resto va por RPC
-- SECURITY DEFINER). Rollback: re-conceder desde el snapshot de grants
-- previo; porra_ranking(jsonb,date) con grant execute a anon, authenticated.
begin;

-- 1) Revocar todo a cliente en tablas/vistas/secuencias actuales de public
--    (fail-closed: un objeto nuevo sin grant en esta lista queda sin acceso)
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p','v','m')
  loop
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', r.relname);
  end loop;
  for r in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'S'
  loop
    execute format('revoke all privileges on sequence public.%I from public, anon, authenticated', r.relname);
  end loop;
  -- defensivo: funciones trigger/event_trigger nunca ejecutables por cliente
  for r in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and pg_get_function_result(p.oid) in ('trigger','event_trigger')
  loop
    execute format('revoke execute on function public.%I(%s) from public, anon, authenticated', r.proname, r.args);
  end loop;
end $$;

-- grants de columna: normalizar antes de re-conceder
revoke update (favorite_team_id, favorite_team_ids) on table public.profiles
  from public, anon, authenticated;
revoke update (team_name) on table public.fantasy_teams
  from public, anon, authenticated;

-- 2) Lectura publica (politicas SELECT para anon/authenticated o public)
grant select on table
  public.basketball_scores, public.career_club_competitions,
  public.career_club_match_history, public.career_club_match_stats,
  public.career_clubs, public.career_competition_data_sources,
  public.career_competitions, public.career_player_competitions,
  public.career_player_match_rankings, public.career_player_match_stats,
  public.career_player_season_comparison, public.career_player_season_stats,
  public.career_players, public.competition_players, public.competitions,
  public.fantasy_player_market_values, public.fantasy_player_price_history,
  public.fantasy_rounds, public.football_standings, public.live_chat_messages,
  public.market_listings, public.player_match_points,
  public.player_season_stats, public.players, public.porra_matches
to anon, authenticated;

-- 3) Lectura con sesion (filas propias segun RLS, catalogo y embeds FK)
grant select on table
  public.basketball_daily_claims, public.basketball_leaderboard,
  public.basketball_profiles, public.basketball_runs,
  public.career_manager_resources, public.career_manager_shop_history,
  public.career_player_ratings, public.career_saves,
  public.career_save_clubs, public.career_save_fixtures,
  public.career_save_match_decisions, public.career_save_match_events,
  public.career_save_players, public.career_save_season_history,
  public.career_save_tactics, public.career_save_transfer_offers,
  public.career_training_weeks, public.fantasy_leagues,
  public.fantasy_team_settings, public.fantasy_teams,
  public.fantasy_transfer_history, public.league_members,
  public.market_transactions, public.profile_favorite_teams,
  public.profiles, public.team_players, public.user_point_earnings,
  public.user_point_wallets
to authenticated;

-- 4) Escritura directa minima del cliente (RLS sigue mandando por fila)
grant insert, update, delete on table
  public.career_saves, public.career_save_fixtures, public.career_save_players
to authenticated;
grant insert, update on table
  public.career_save_clubs, public.career_save_tactics,
  public.career_save_transfer_offers, public.career_training_weeks,
  public.fantasy_team_settings
to authenticated;
grant insert on table
  public.career_save_match_events, public.career_save_match_decisions,
  public.fantasy_teams, public.live_chat_messages
to authenticated;
grant insert, delete on table public.profile_favorite_teams to authenticated;
grant update (favorite_team_id, favorite_team_ids) on table public.profiles
  to authenticated;
grant update (team_name) on table public.fantasy_teams
  to authenticated;
grant usage on sequence public.live_chat_messages_id_seq to authenticated;

-- 5) Sobrecarga muerta de la porra: fuera del cliente (sin DROP)
revoke execute on function public.porra_ranking(jsonb, date)
  from public, anon, authenticated;

-- 6) Que no se repita: objetos futuros creados por postgres sin grants cliente
alter default privileges for role postgres in schema public
  revoke all privileges on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all privileges on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

commit;
