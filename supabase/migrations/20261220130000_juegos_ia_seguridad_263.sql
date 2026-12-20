-- Juegos/IA/seguridad tras PR #263 (auditoria Basket/Fantasy/Carrera/
-- porra/chat/agente IA contra produccion antes de tocar nada).
--
-- Hallazgos reales:
-- 1. Carrera: las tablas de partida son escribibles por el cliente
--    (RLS de dueno) y los contadores de clasificacion, los marcadores
--    de fixture y el minuto de descuento no tenian suelo ni techo:
--    played/points/goles negativos o de miles de millones y
--    home_score negativo rompian la clasificacion y el motor de la
--    propia partida (y cualquier ranking que los lea). Los importes
--    (budget ya acotado por abajo, wage_budget, market_value,
--    weekly_wage, fee) tampoco tenian techo util. Topes muy por
--    encima del uso real medido en produccion (1 partida, budget
--    maximo 25 M, wage_budget 350 k, weekly_wage 550).
-- 2. Fantasy: el nombre reservado solo cubria el prefijo exacto
--    "liga global pelota caliente"; una liga privada llamada
--    "Liga Global" o "Liga Global LaLiga" se presentaba como la
--    oficial en la clasificacion de sus miembros. Se reserva todo
--    nombre que empiece por "liga global" (sin ligas en produccion
--    con ese nombre: 0 ligas creadas).
--
-- Rollback: drop de las constraints *_263_cap y restaurar
-- create_fantasy_league de 20261220110000.

alter table public.career_save_clubs
  add constraint career_save_clubs_counters_263_cap check (
    played between 0 and 100000
    and wins between 0 and 100000
    and draws between 0 and 100000
    and losses between 0 and 100000
    and goals_for between 0 and 1000000
    and goals_against between 0 and 1000000
    and points between 0 and 300000
    and wage_budget between 0 and 1000000000
  );

alter table public.career_save_fixtures
  add constraint career_save_fixtures_scores_263_cap check (
    (home_score is null or home_score between 0 and 30)
    and (away_score is null or away_score between 0 and 30)
  );

alter table public.career_save_match_events
  add constraint career_save_match_events_stoppage_263_cap check (
    stoppage_minute is null or stoppage_minute between 0 and 30
  );

alter table public.career_save_players
  add constraint career_save_players_money_263_cap check (
    market_value between 0 and 1000000000
    and weekly_wage between 0 and 10000000
  );

alter table public.career_save_transfer_offers
  add constraint career_save_transfer_offers_money_263_cap check (
    fee between 0 and 1000000000
    and weekly_wage between 0 and 10000000
  );

-- Misma funcion que en produccion; solo cambia la reserva del nombre.
create or replace function public.create_fantasy_league(
  p_team_id uuid, p_name text, p_is_public boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.fantasy_teams%rowtype;
  new_league public.fantasy_leagues%rowtype;
  v_name text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para crear una liga';
  end if;
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;
  if length(v_name) not between 3 and 40 then
    raise exception 'El nombre debe tener entre 3 y 40 caracteres';
  end if;
  -- La unica liga publica por competicion es la Liga Global, que crea
  -- join_public_fantasy_league con nombre fijo. p_is_public se ignora
  -- a proposito (compatibilidad con el cliente): toda liga creada por
  -- un usuario es privada y se entra con su codigo de invitacion.
  -- Reservado todo "liga global..." (con o sin "Pelota Caliente"):
  -- "Liga Global" a secas ya se leia como la oficial.
  if lower(v_name) like 'liga global%' then
    raise exception 'Ese nombre está reservado para la Liga Global';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('fantasy_create_league:' || auth.uid()::text));
  if (select count(*) from public.fantasy_leagues l
       where l.owner_id = auth.uid()
         and l.competition_slug = t.competition_slug) >= 10 then
    raise exception 'Ya has creado 10 ligas en esta competición';
  end if;
  insert into public.fantasy_leagues(competition_slug, name, owner_id, is_public)
  values (t.competition_slug, v_name, auth.uid(), false)
  returning * into new_league;
  insert into public.league_members(league_id, team_id)
  values (new_league.id, t.id);
  return jsonb_build_object(
    'success', true, 'league_id', new_league.id,
    'invite_code', new_league.invite_code, 'name', new_league.name,
    'is_public', false);
end;
$$;

revoke all on function public.create_fantasy_league(uuid, text, boolean) from public, anon;
grant execute on function public.create_fantasy_league(uuid, text, boolean) to authenticated;
