-- Juegos/IA/seguridad tras PR #259: antibloqueo de torneos, perfil
-- Basket para jugadores solo-duelos, mercado Fantasy del dia y topes
-- de tamano en lo que el cliente puede escribir.
--
-- Hallazgos de la auditoria (produccion, 2026-12-20):
-- 1. Torneo de amigos en lobby sin respuesta: no caducaba nunca ni
--    habia forma de cancelarlo, y ocupaba para siempre 1 de los 3
--    huecos del creador. Ahora el lobby caduca a los 7 dias: se
--    cancela al crear otro torneo y responder tarde da error claro.
-- 2. Quien solo juega duelos/torneos puede no tener fila en
--    basketball_profiles (solo la crea basketball_start_run): el
--    claim ELO de temporada le fallaba siempre con "No se encontro
--    tu perfil". Backfill + trigger al crear el perfil.
-- 3. buy_market_player no miraba market_day: tras el cambio de dia
--    UTC y antes de que fantasy_ensure_market_offers corriera, se
--    compraba la oferta de ayer a precio de ayer. Ensure va ahora
--    antes de elegir la oferta (caduca ayer y repone hoy).
-- 4. Columnas jsonb/texto escribibles por el cliente sin tope de
--    tamano (settings de Carrera 428 B reales, match_state 5 B):
--    una cuenta podia inflar la BD con filas de MBs. Topes muy por
--    encima del uso real medido en produccion.
-- 5. validate_fantasy_lineup: clave tipo DEF-99999999999999999999
--    pasaba el regex y reventaba el cast a integer con un error
--    feo; el puesto admite 1-2 digitos.
--
-- Rollback: recrear las 4 funciones desde la migracion anterior que
-- las define, drop trigger/funcion de perfil Basket y drop de las
-- constraints *_size_cap. El backfill de basketball_profiles se
-- queda (filas vacias legitimas, como las de basketball_start_run).

begin;

CREATE OR REPLACE FUNCTION public.basketball_create_friend_tournament(p_name text, p_opponents text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_id uuid; v_names text[]; v_ids uuid[]; v_i integer; v_target uuid;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para organizar un torneo.';
  end if;
  if nullif(btrim(p_name), '') is null
     or length(btrim(p_name)) not between 3 and 40 then
    raise exception 'El nombre debe tener entre 3 y 40 caracteres.';
  end if;
  if coalesce(array_length(p_opponents, 1), 0) <> 3 then
    raise exception 'Necesitas invitar exactamente a tres amigos.';
  end if;
  -- Un lobby sin respuesta no bloquea para siempre uno de los 3
  -- huecos del creador: a los 7 dias se cancela solo (como la sala
  -- de duelo sin empezar en basketball_duel_claim_timeout).
  update public.basketball_friend_tournaments
     set status = 'cancelled', updated_at = now()
   where creator_id = v_uid and status = 'lobby'
     and created_at < now() - interval '7 days';
  if (select count(*) from public.basketball_friend_tournaments t
       where t.creator_id = v_uid
         and t.status in ('lobby', 'semifinals', 'final')) >= 3 then
    raise exception 'Ya tienes 3 torneos en curso: termina o cancela uno antes de crear otro.';
  end if;
  v_names := p_opponents;
  if exists (select 1 from unnest(v_names) n
              where nullif(btrim(n), '') is null) then
    raise exception 'Revisa los tres nombres de usuario.';
  end if;
  if (select count(distinct lower(btrim(n))) from unnest(v_names) n) <> 3 then
    raise exception 'No repitas jugadores.';
  end if;
  for v_i in 1..3 loop
    select p.id into v_target from public.profiles p
     where lower(p.username) = lower(btrim(v_names[v_i])) limit 1;
    if v_target is null or v_target = v_uid then
      raise exception 'No se ha encontrado uno de los amigos invitados.';
    end if;
    if not exists (select 1 from public.basketball_friends f
                    where f.user_low = least(v_uid, v_target)
                      and f.user_high = greatest(v_uid, v_target)) then
      raise exception 'Todos los invitados deben ser amigos tuyos.';
    end if;
    v_ids := array_append(v_ids, v_target);
  end loop;
  insert into public.basketball_friend_tournaments(name, creator_id)
  values (btrim(p_name), v_uid) returning id into v_id;
  insert into public.basketball_friend_tournament_players(
    tournament_id, user_id, seed, status, joined_at)
  values (v_id, v_uid, 1, 'accepted', now()),
         (v_id, v_ids[1], 2, 'invited', null),
         (v_id, v_ids[2], 3, 'invited', null),
         (v_id, v_ids[3], 4, 'invited', null);
  return jsonb_build_object('tournament_id', v_id, 'status', 'lobby', 'invited', 3);
end;
$function$;

revoke all on function public.basketball_create_friend_tournament(text, text[])
  from public, anon;
grant execute on function public.basketball_create_friend_tournament(text, text[])
  to authenticated;

CREATE OR REPLACE FUNCTION public.basketball_reply_friend_tournament(p_tournament_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_t public.basketball_friend_tournaments%rowtype; v_count integer; v_p1 uuid;v_p2 uuid;v_p3 uuid;v_p4 uuid;v_ch1 uuid;v_ch2 uuid;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_t from public.basketball_friend_tournaments where id=p_tournament_id for update;
 if not found or v_t.status<>'lobby' then raise exception 'La invitación ya no está disponible.'; end if;
 if v_t.created_at < now() - interval '7 days' then raise exception 'La invitación ha caducado: el torneo llevaba más de 7 días esperando en el lobby.'; end if;
 update public.basketball_friend_tournament_players set status=case when p_accept then 'accepted' else 'declined' end,joined_at=case when p_accept then now() else null end
 where tournament_id=p_tournament_id and user_id=v_uid and status='invited';
 if not found then raise exception 'No tienes una invitación pendiente para este torneo.'; end if;
 if not p_accept then
  update public.basketball_friend_tournaments set status='cancelled',updated_at=now() where id=p_tournament_id;
  return jsonb_build_object('accepted',false,'cancelled',true);
 end if;
 select count(*) into v_count from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and status='accepted';
 if v_count=4 then
  select user_id into v_p1 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=1;
  select user_id into v_p2 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=2;
  select user_id into v_p3 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=3;
  select user_id into v_p4 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=4;
  insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
  values(v_p1,v_p2,60,'medium') returning id into v_ch1;
  insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
  values(v_p3,v_p4,60,'medium') returning id into v_ch2;
  insert into public.basketball_friend_tournament_matches(tournament_id,round,slot,player_one,player_two,challenge_id,status)
  values(p_tournament_id,'semifinal',1,v_p1,v_p2,v_ch1,'challenge_sent'),
        (p_tournament_id,'semifinal',2,v_p3,v_p4,v_ch2,'challenge_sent');
  update public.basketball_friend_tournaments set status='semifinals',updated_at=now() where id=p_tournament_id;
 end if;
 return jsonb_build_object('accepted',true,'all_joined',v_count=4,'status',case when v_count=4 then 'semifinals' else 'lobby' end);
end;$function$;

revoke all on function public.basketball_reply_friend_tournament(uuid, boolean)
  from public, anon;
grant execute on function public.basketball_reply_friend_tournament(uuid, boolean)
  to authenticated;

-- Perfil Basket desde que existe el perfil: los claims (ELO,
-- semanal, mensual, diario) actualizan basketball_profiles y sin
-- fila fallan o pierden la recompensa.
insert into public.basketball_profiles (user_id)
select p.id from public.profiles p
where not exists (select 1 from public.basketball_profiles b
                   where b.user_id = p.id)
on conflict (user_id) do nothing;

create or replace function private.basketball_profile_on_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.basketball_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

revoke all on function private.basketball_profile_on_profile()
  from public, anon, authenticated;

drop trigger if exists profiles_basketball_profile on public.profiles;
create trigger profiles_basketball_profile
  after insert on public.profiles
  for each row execute function private.basketball_profile_on_profile();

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
  -- Mercado del dia antes de comprar: ensure caduca las ofertas de
  -- ayer y repone las de hoy. Sin esto, el primer comprador tras el
  -- cambio de dia compraba a precio de ayer (y el cliente enseñaba
  -- esas ofertas como si fueran las de hoy).
  perform public.fantasy_ensure_market_offers(t.competition_slug);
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
  return jsonb_build_object(
    'success', true, 'player_id', l.player_id, 'price', l.listed_price,
    'roster_count', current_count + 1, 'roster_max', 18
  );
end;
$function$;

revoke all on function public.buy_market_player(uuid, uuid)
  from public, anon;
grant execute on function public.buy_market_player(uuid, uuid)
  to authenticated;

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
             where k !~ '^(POR|DEF|MED|DEL)-[0-9]{1,2}$') then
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
$function$;

revoke all on function public.validate_fantasy_lineup()
  from public, anon, authenticated;

-- Topes de tamano: uso real medido 2026-12-20 entre parentesis.
do $do$
declare
  v record;
begin
  for v in
    select * from (values
      ('career_saves', 'settings', 'pg_column_size(settings) <= 32768'),
      ('career_save_fixtures', 'match_state', 'pg_column_size(match_state) <= 32768'),
      ('career_save_fixtures', 'round_label', 'char_length(round_label) <= 80'),
      ('career_save_fixtures', 'season', 'char_length(season) <= 20'),
      ('career_save_fixtures', 'engine_version', 'char_length(engine_version) <= 80'),
      ('career_save_fixtures', 'competition_slug', 'char_length(competition_slug) <= 60'),
      ('career_save_clubs', 'club_name', 'char_length(club_name) <= 120'),
      ('career_save_clubs', 'short_name', 'char_length(short_name) <= 40'),
      ('career_save_clubs', 'group_name', 'char_length(group_name) <= 80'),
      ('career_save_clubs', 'logo_url', 'char_length(logo_url) <= 2048'),
      ('career_save_clubs', 'competition_slug', 'char_length(competition_slug) <= 60'),
      ('career_save_players', 'player_name', 'char_length(player_name) <= 120'),
      ('career_save_players', 'photo_url', 'char_length(photo_url) <= 2048'),
      ('career_save_players', 'nationality', 'char_length(nationality) <= 80'),
      ('career_save_players', 'development', 'pg_column_size(development) <= 4096'),
      ('career_save_players', 'secondary_positions', 'coalesce(array_length(secondary_positions, 1), 0) <= 10'),
      ('career_save_tactics', 'lineup', 'pg_column_size(lineup) <= 8192'),
      ('career_save_tactics', 'instructions', 'pg_column_size(instructions) <= 4096'),
      ('career_save_tactics', 'tactic_name', 'char_length(tactic_name) <= 80'),
      ('career_save_match_events', 'details', 'pg_column_size(details) <= 4096'),
      ('career_save_match_events', 'event_key', 'char_length(event_key) <= 120'),
      ('career_save_match_decisions', 'options', 'pg_column_size(options) <= 4096'),
      ('career_save_match_decisions', 'applied_effects', 'pg_column_size(applied_effects) <= 4096'),
      ('career_save_match_decisions', 'prompt', 'char_length(prompt) <= 500'),
      ('career_save_match_decisions', 'decision_key', 'char_length(decision_key) <= 120'),
      ('career_save_match_decisions', 'selected_option', 'char_length(selected_option) <= 200'),
      ('career_save_transfer_offers', 'terms', 'pg_column_size(terms) <= 4096'),
      ('career_training_weeks', 'plan', 'pg_column_size(plan) <= 8192'),
      ('fantasy_team_settings', 'lineup_assignments', 'pg_column_size(lineup_assignments) <= 4096'),
      ('fantasy_team_settings', 'bench_assignments', 'pg_column_size(bench_assignments) <= 4096'),
      ('profiles', 'favorite_team_ids', 'coalesce(array_length(favorite_team_ids, 1), 0) <= 20')
    ) as t(tabla, columna, regla)
  loop
    if not exists (select 1 from pg_constraint
                    where conname = v.tabla || '_' || v.columna || '_size_cap'
                      and conrelid = ('public.' || v.tabla)::regclass) then
      execute format('alter table public.%I add constraint %I check (%s)',
                     v.tabla, v.tabla || '_' || v.columna || '_size_cap', v.regla);
    end if;
  end loop;
end;
$do$;

commit;
