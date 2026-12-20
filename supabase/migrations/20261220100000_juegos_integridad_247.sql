-- Juegos/IA/seguridad/movil (2026-12-20, tras PR #246).
-- Auditado en produccion antes de tocar nada:
-- - Ligas privadas Fantasy: el codigo de invitacion (10 hex) se podia
--   probar sin limite de intentos por PostgREST. Ahora los intentos
--   fallidos se registran (tabla privada sin grants) y a los 20 en una
--   hora se frena; el fallo devuelve success=false en vez de excepcion
--   para que el registro del intento no se revierta con la transaccion.
-- - Mercado Fantasy: comprar/vender el mismo jugador en bucle era gratis
--   (reembolso integro) y generaba historial/listados sin limite.
--   Tope de 60 movimientos por equipo y hora (crear la plantilla son 18).
-- - Alineacion Fantasy: tactic_style/tactic_intensity se escribian por
--   columnas sin validar; ahora lista cerrada como formacion/puestos.
-- - Basket: sin perfil, el nombre de la marca era el texto libre del
--   cliente (suplantacion en clasificaciones). Sin perfil: "Jugador".
-- - Chat: el hash anti-duplicado no normalizaba espacios ni caracteres
--   de ancho cero; "hola  a  todos" o con ZWSP saltaba el freno de 2 min.
-- - Carrera: una partida tenia 20 partidas por usuario pero filas sin
--   limite dentro de cada una (jugadores/fixtures/eventos/...): abuso de
--   almacenamiento con una cuenta. Topes generosos por partida con
--   trigger por sentencia (sin coste por fila al crear la partida, que
--   inserta miles de jugadores) y tope de equipos favoritos por usuario.
-- Rollback: recrear join_fantasy_league/buy_market_player/
-- sell_fantasy_player/validate_fantasy_lineup de las migraciones
-- anteriores, guard_live_chat_message de 20261220080000,
-- guard_basketball_score_name anterior, drop de los triggers
-- *_rows_cap y de public.fantasy_league_join_attempts.

begin;

-- ---------------------------------------------------------------------------
-- Fantasy: freno de intentos de codigo de invitacion.
-- ---------------------------------------------------------------------------
create table if not exists public.fantasy_league_join_attempts (
  user_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.fantasy_league_join_attempts enable row level security;
revoke all on table public.fantasy_league_join_attempts from anon, authenticated;
create index if not exists fantasy_league_join_attempts_user_created_idx
  on public.fantasy_league_join_attempts (user_id, created_at desc);

create or replace function public.join_fantasy_league(
  p_invite_code text, p_team_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  t public.fantasy_teams%rowtype;
  l public.fantasy_leagues%rowtype;
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_failed integer;
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('fantasy_join:' || auth.uid()::text));
  delete from public.fantasy_league_join_attempts
   where user_id = auth.uid() and created_at < now() - interval '1 day';
  select count(*) into v_failed
    from public.fantasy_league_join_attempts
   where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_failed >= 20 then
    return jsonb_build_object('success', false,
      'error', 'Demasiados códigos probados seguidos: espera un rato e inténtalo otra vez.');
  end if;
  if length(v_code) between 6 and 20 then
    select * into l from public.fantasy_leagues
     where invite_code = v_code for update;
  end if;
  if l.id is null then
    insert into public.fantasy_league_join_attempts (user_id)
    values (auth.uid());
    return jsonb_build_object('success', false,
      'error', 'Código de invitación no válido');
  end if;
  if l.competition_slug <> t.competition_slug then
    raise exception 'El equipo pertenece a otra competición';
  end if;
  if not exists (select 1 from public.league_members lm
                  where lm.league_id = l.id and lm.team_id = t.id)
     and (select count(*) from public.league_members lm
           where lm.league_id = l.id) >= 100 then
    raise exception 'Esta liga ya tiene 100 equipos';
  end if;
  insert into public.league_members(league_id, team_id)
  values (l.id, t.id) on conflict do nothing;
  return jsonb_build_object(
    'success', true, 'league_id', l.id, 'league_name', l.name);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Basket: el nombre publico sale del perfil o es "Jugador", nunca texto
-- libre del cliente.
-- ---------------------------------------------------------------------------
create or replace function public.guard_basketball_score_name()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  chosen_name text;
begin
  select nullif(trim(p.username), '') into chosen_name
  from public.profiles p
  where p.id = new.user_id;
  if chosen_name is not null and chosen_name not like '%@%' then
    new.player_name := left(chosen_name, 24);
  else
    new.player_name := 'Jugador';
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Carrera/favoritos: topes de filas por partida y por usuario.
-- Trigger por sentencia con tabla de transicion: el conteo se hace una
-- vez por INSERT (crear partida inserta miles de filas en lotes).
-- ---------------------------------------------------------------------------
create or replace function private.career_save_rows_cap()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_cap integer := TG_ARGV[0]::integer;
  v_key text := TG_ARGV[1];
  v_bad uuid;
begin
  execute format(
    'select k from (select %I as k, count(*) as c from public.%I '
    || 'where %I in (select distinct %I from new_rows) group by %I) x '
    || 'where c > $1 limit 1',
    v_key, TG_TABLE_NAME, v_key, v_key, v_key)
    using v_cap into v_bad;
  if v_bad is not null then
    raise exception 'Se ha alcanzado el límite de datos guardados en %', TG_TABLE_NAME;
  end if;
  return null;
end;
$function$;
revoke all on function private.career_save_rows_cap()
  from public, anon, authenticated;

drop trigger if exists career_save_players_rows_cap on public.career_save_players;
create trigger career_save_players_rows_cap
  after insert on public.career_save_players
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('9000', 'save_id');
drop trigger if exists career_save_fixtures_rows_cap on public.career_save_fixtures;
create trigger career_save_fixtures_rows_cap
  after insert on public.career_save_fixtures
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('8000', 'save_id');
drop trigger if exists career_save_clubs_rows_cap on public.career_save_clubs;
create trigger career_save_clubs_rows_cap
  after insert on public.career_save_clubs
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('600', 'save_id');
drop trigger if exists career_save_tactics_rows_cap on public.career_save_tactics;
create trigger career_save_tactics_rows_cap
  after insert on public.career_save_tactics
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('100', 'save_id');
drop trigger if exists career_save_transfer_offers_rows_cap on public.career_save_transfer_offers;
create trigger career_save_transfer_offers_rows_cap
  after insert on public.career_save_transfer_offers
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('3000', 'save_id');
drop trigger if exists career_training_weeks_rows_cap on public.career_training_weeks;
create trigger career_training_weeks_rows_cap
  after insert on public.career_training_weeks
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('800', 'save_id');
drop trigger if exists career_save_match_events_rows_cap on public.career_save_match_events;
create trigger career_save_match_events_rows_cap
  after insert on public.career_save_match_events
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('80000', 'save_id');
drop trigger if exists career_save_match_decisions_rows_cap on public.career_save_match_decisions;
create trigger career_save_match_decisions_rows_cap
  after insert on public.career_save_match_decisions
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('30000', 'save_id');
drop trigger if exists career_save_season_history_rows_cap on public.career_save_season_history;
create trigger career_save_season_history_rows_cap
  after insert on public.career_save_season_history
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('200', 'save_id');
drop trigger if exists profile_favorite_teams_rows_cap on public.profile_favorite_teams;
create trigger profile_favorite_teams_rows_cap
  after insert on public.profile_favorite_teams
  referencing new table as new_rows
  for each statement execute function private.career_save_rows_cap('100', 'user_id');

CREATE OR REPLACE FUNCTION public.buy_market_player(p_team_id uuid, p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.fantasy_teams%rowtype;
  l public.market_listings%rowtype;
  current_count integer;
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  if (select count(*) from public.fantasy_transfer_history h
       where h.team_id = t.id and h.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Demasiados fichajes seguidos: espera un rato antes de seguir moviendo la plantilla.';
  end if;
  select * into l from public.market_listings
   where id = p_listing_id and competition_slug = t.competition_slug
   for update;
  if not found or l.status <> 'available' then raise exception 'Este jugador ya no está disponible'; end if;

  select count(*) into current_count from public.team_players where team_id = t.id;
  if current_count >= 18 then
    raise exception 'Tu plantilla ya tiene 18 jugadores (11 titulares + 7 suplentes)';
  end if;
  if t.budget < l.listed_price then raise exception 'No tienes presupuesto suficiente'; end if;
  if exists (select 1 from public.team_players where team_id = t.id and player_id = l.player_id) then
    raise exception 'Ya tienes este jugador';
  end if;

  update public.fantasy_teams set budget = budget - l.listed_price where id = t.id;
  insert into public.team_players(team_id, player_id, purchase_price)
    values (t.id, l.player_id, l.listed_price);
  update public.market_listings set status = 'sold', sold_to_team_id = t.id where id = l.id;
  insert into public.market_transactions(listing_id, team_id, player_id, amount)
    values (l.id, t.id, l.player_id, l.listed_price);
  insert into public.fantasy_transfer_history(team_id, player_id, action, amount, listing_id)
    values (t.id, l.player_id, 'buy', l.listed_price, l.id);
  perform public.fantasy_ensure_market_offers(t.competition_slug);

  return jsonb_build_object(
    'success', true, 'player_id', l.player_id, 'price', l.listed_price,
    'roster_count', current_count + 1, 'roster_max', 18
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sell_fantasy_player(p_team_id uuid, p_player_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.fantasy_teams%rowtype;
  owned public.team_players%rowtype;
  s public.fantasy_team_settings%rowtype;
  sold_position text;
  starter_key text;
  bench_key text;
  promoted uuid;
  new_lineup jsonb;
  new_bench jsonb;
  new_captain uuid;
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  if (select count(*) from public.fantasy_transfer_history h
       where h.team_id = t.id and h.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Demasiados fichajes seguidos: espera un rato antes de seguir moviendo la plantilla.';
  end if;
  select * into owned from public.team_players
   where team_id = t.id and player_id = p_player_id
   for update;
  if not found then raise exception 'Ese jugador no pertenece a tu equipo'; end if;

  insert into public.fantasy_transfer_history(team_id, player_id, action, amount)
    values (t.id, p_player_id, 'sell', owned.purchase_price);
  delete from public.team_players where id = owned.id;
  update public.fantasy_teams set budget = budget + owned.purchase_price where id = t.id;

  select * into s from public.fantasy_team_settings where team_id = t.id for update;
  if found then
    select position into sold_position from public.players where id = p_player_id;
    new_lineup := coalesce(s.lineup_assignments, '{}'::jsonb);
    new_bench := coalesce(s.bench_assignments, '{}'::jsonb);
    new_captain := s.captain_player_id;

    select key into bench_key from jsonb_each_text(new_bench)
     where value = p_player_id::text limit 1;
    if bench_key is not null then new_bench := new_bench - bench_key; end if;

    select key into starter_key from jsonb_each_text(new_lineup)
     where value = p_player_id::text limit 1;
    if starter_key is not null then
      select b.key, b.value::uuid into bench_key, promoted
        from jsonb_each_text(new_bench) b
        join public.players p on p.id = b.value::uuid
       where p.position = sold_position
       order by case when b.key ~ '^bench-[0-9]+$'
                     then substring(b.key from 7)::integer else 1000 end
       limit 1;
      if promoted is not null then
        new_lineup := jsonb_set(new_lineup, array[starter_key], to_jsonb(promoted::text));
        new_bench := new_bench - bench_key;
        if new_captain = p_player_id then new_captain := promoted; end if;
      else
        new_lineup := new_lineup - starter_key;
        if new_captain = p_player_id then
          select value::uuid into new_captain from jsonb_each_text(new_lineup) limit 1;
        end if;
      end if;
    elsif new_captain = p_player_id then
      select value::uuid into new_captain from jsonb_each_text(new_lineup) limit 1;
    end if;

    select coalesce(jsonb_object_agg('bench-' || (rn - 1), value), '{}'::jsonb)
      into new_bench
      from (select value,
                   row_number() over (
                     order by case when key ~ '^bench-[0-9]+$'
                                   then substring(key from 7)::integer else 1000 end
                   ) as rn
              from jsonb_each_text(new_bench)) ordered_bench;

    if new_lineup is distinct from s.lineup_assignments
       or new_bench is distinct from s.bench_assignments
       or new_captain is distinct from s.captain_player_id then
      update public.fantasy_team_settings
         set lineup_assignments = new_lineup,
             bench_assignments = new_bench,
             captain_player_id = new_captain,
             updated_at = now()
       where team_id = t.id;
    end if;
  end if;

  return jsonb_build_object(
    'success', true, 'refund', owned.purchase_price, 'promoted_player_id', promoted
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.validate_fantasy_lineup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer; v_distinct integer; v_owned integer;
  v_def integer; v_med integer; v_del integer;
begin
  if coalesce(new.tactic_style, 'balanced') not in ('balanced','possession','counter','pressing','lowblock')
     or coalesce(new.tactic_intensity, 'normal') not in ('calm','normal','high') then
    raise exception 'Táctica no válida.';
  end if;
  if new.lineup_assignments is null or jsonb_typeof(new.lineup_assignments) <> 'object' then
    raise exception 'Alineación no válida.';
  end if;
  select case new.formation
           when '4-4-2' then 4 when '4-3-3' then 4 when '3-5-2' then 3
           when '5-3-2' then 5 when '4-2-3-1' then 4 end,
         case new.formation
           when '4-4-2' then 4 when '4-3-3' then 3 when '3-5-2' then 5
           when '5-3-2' then 3 when '4-2-3-1' then 5 end,
         case new.formation
           when '4-4-2' then 2 when '4-3-3' then 3 when '3-5-2' then 2
           when '5-3-2' then 2 when '4-2-3-1' then 1 end
    into v_def, v_med, v_del;
  if v_def is null then
    raise exception 'Formación no válida.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.lineup_assignments) k
             where k !~ '^(POR|DEF|MED|DEL)-[0-9]+$') then
    raise exception 'Alineación no válida: puesto desconocido.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.lineup_assignments) k
             where (split_part(k,'-',1) = 'POR' and split_part(k,'-',2)::integer >= 1)
                or (split_part(k,'-',1) = 'DEF' and split_part(k,'-',2)::integer >= v_def)
                or (split_part(k,'-',1) = 'MED' and split_part(k,'-',2)::integer >= v_med)
                or (split_part(k,'-',1) = 'DEL' and split_part(k,'-',2)::integer >= v_del)) then
    raise exception 'Alineación no válida: puesto fuera de la formación.';
  end if;
  select count(*), count(distinct value) into v_count, v_distinct
    from jsonb_each_text(new.lineup_assignments);
  if v_count > 11 then raise exception 'El once titular admite máximo 11 jugadores.'; end if;
  if v_distinct <> v_count then raise exception 'Un jugador no puede ocupar dos puestos.'; end if;
  if new.captain_player_id is not null and not exists (
       select 1 from jsonb_each_text(new.lineup_assignments)
        where value = new.captain_player_id::text) then
    raise exception 'El capitán debe estar en el once titular.';
  end if;
  select count(*) into v_owned from public.team_players tp
   where tp.team_id = new.team_id
     and tp.player_id::text in (select value from jsonb_each_text(new.lineup_assignments));
  if v_owned <> v_count then
    raise exception 'Todos los titulares deben pertenecer a tu plantilla.';
  end if;
  if exists (select 1 from jsonb_each_text(new.lineup_assignments) e
             join public.players p on p.id::text = e.value
             where p.position is distinct from split_part(e.key,'-',1)) then
    raise exception 'Cada titular debe jugar en la posición de su puesto.';
  end if;
  return new;
end;
$function$
;

-- Chat: hash anti-duplicado normalizado (resto igual que 20261220080000).
create or replace function public.guard_live_chat_message()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  last_message timestamptz;
  chosen_name text;
  recent_count integer;
  link_count integer;
  v_hash text;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Debes iniciar sesión para participar en el chat.';
  end if;
  -- La fecha la pone el servidor: ni created_at en pasado para
  -- saltarse los frenos ni en futuro para clavarse arriba del chat.
  new.created_at := now();
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('live_chat:' || new.user_id::text));
  new.message := trim(new.message);
  if char_length(new.message) < 1 or char_length(new.message) > 500 then
    raise exception 'El mensaje debe tener entre 1 y 500 caracteres.';
  end if;
  -- Hash normalizado: espacios repetidos y caracteres de ancho cero
  -- no crean un mensaje "distinto" para el freno de duplicados.
  v_hash := pg_catalog.md5(pg_catalog.regexp_replace(
    pg_catalog.translate(lower(new.message),
      E'\u200b\u200c\u200d\ufeff', ''),
    '\s+', ' ', 'g'));
  -- Los frenos miran el registro de intentos, no los mensajes vivos:
  -- borrar el propio mensaje no reinicia ningun contador.
  select created_at into last_message
  from public.live_chat_rate_log
  where user_id = new.user_id
  order by created_at desc
  limit 1;
  if last_message is not null and last_message > now() - interval '5 seconds' then
    raise exception 'Espera unos segundos antes de enviar otro mensaje.';
  end if;
  if exists (
    select 1 from public.live_chat_rate_log
    where user_id = new.user_id
      and created_at > now() - interval '2 minutes'
      and message_hash = v_hash
  ) then
    raise exception 'Espera: ese mensaje ya lo has enviado hace nada.';
  end if;
  select count(*) into recent_count
  from public.live_chat_rate_log
  where user_id = new.user_id
    and created_at > now() - interval '10 minutes';
  if recent_count >= 20 then
    raise exception 'Espera unos minutos: has enviado muchos mensajes seguidos.';
  end if;
  link_count := (
    select count(*) from pg_catalog.regexp_matches(
      lower(new.message), '(https?://|www\.)', 'g'));
  if link_count > 3 then
    raise exception 'Espera: demasiados enlaces en un solo mensaje (spam).';
  end if;
  select nullif(trim(p.username), '') into chosen_name
  from public.profiles p
  where p.id = new.user_id;
  if chosen_name is null or chosen_name like '%@%' then
    chosen_name := 'Aficionado';
  end if;
  new.display_name := left(chosen_name, 32);
  insert into public.live_chat_rate_log (user_id, message_hash, created_at)
  values (new.user_id, v_hash, new.created_at);
  -- Limpieza oportunista: el registro solo sirve para las ventanas
  -- de 10 minutos; un dia de margen sobra.
  delete from public.live_chat_rate_log
  where user_id = new.user_id
    and created_at < now() - interval '1 day';
  return new;
end;
$function$;

commit;
