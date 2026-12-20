-- Juegos/IA/seguridad (2026-12-20, tras PR #254).
-- Auditado en produccion antes de tocar nada (solo lectura):
-- - Fantasy: create_fantasy_league aceptaba p_is_public=true de
--   cualquier usuario con sesion. Como hay un indice unico de UNA liga
--   publica por competicion y join_public_fantasy_league se une a "la"
--   liga publica de la competicion, el primer usuario que creara una
--   liga publica con el nombre que quisiera ocupaba el hueco de la
--   Liga Global: todos los demas acababan en su liga (con su nombre),
--   legible por cualquier cuenta autenticada (nombre, codigo de
--   invitacion y owner_id por la policy de lectura publica), y la
--   Liga Global de verdad ya no se podia crear (unique violation al
--   insertarla o union silenciosa a la falsa). En produccion aun no
--   habia ninguna liga creada, asi que el hueco seguia libre.
-- - El cliente ya crea ligas privadas (p_is_public:false en
--   fantasy.js): forzar privada en servidor no cambia la UX.
-- - De paso: nombre reservado "Liga Global Pelota Caliente" para que
--   una liga privada no se haga pasar por la global al compartir el
--   codigo, y candado por usuario para que el tope de 10 ligas por
--   competicion no se salte creando varias a la vez.
-- Rollback: recrear create_fantasy_league tal como estaba (insert con el
-- p_is_public del cliente y sin candado ni nombre reservado).

begin;

create or replace function public.create_fantasy_league(
  p_team_id uuid, p_name text, p_is_public boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
  if lower(v_name) like 'liga global pelota caliente%' then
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
$function$;

revoke all on function public.create_fantasy_league(uuid, text, boolean)
  from public, anon;
grant execute on function public.create_fantasy_league(uuid, text, boolean)
  to authenticated;

commit;
