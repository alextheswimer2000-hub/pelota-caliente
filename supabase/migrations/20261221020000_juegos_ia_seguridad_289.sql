-- Juegos/IA/seguridad tras PR #268 (agente v44): auditoria Basket
-- duelos/ELO/torneos, Fantasy mercado/ligas, Carrera partidas/
-- entrenamiento, chat anti-spam y RLS/grants en produccion antes de
-- tocar funciones (RLS en todas las tablas, vistas security_invoker,
-- RPC secdef con search_path='', chat publico sin user_id, ELO con
-- locks ordenados e idempotente, Fantasy con locks y frenos).
--
-- Hallazgos reales:
-- 1. Basket: crear reto no serializaba la pareja y crear torneo no
--    serializaba al creador; llamadas concurrentes pasaban a la vez
--    el duplicado pendiente / tope de 10 retos y el tope de 3
--    torneos. Advisory locks por pareja y por creador (sin indice
--    unico de reto pendiente: las semifinales de torneo insertan
--    retos de la misma pareja por otra via y se romperian).
-- 2. Chat: el freno de enlaces solo contaba https:// y www.; los
--    dominios desnudos de spam (bit.ly/..., t.me/..., casino.top)
--    pasaban. Ahora cuentan igual, sin doble conteo de la URL.
-- 3. Carrera: trainingWeeksApplied crecia sin tope dentro del cap
--    de 4096 B de development; en partidas largas (~250 semanas)
--    el entrenamiento empezaria a fallar por constraint. Se
--    conservan las ultimas 60 semanas y progress_points se acota.
--
-- Rollback: restaurar las 4 funciones de produccion anteriores
-- (basketball_create_duel_challenge, basketball_create_friend_
-- tournament, guard_live_chat_message, career_apply_weekly_training).

CREATE OR REPLACE FUNCTION public.basketball_create_duel_challenge(p_username text, p_duration integer DEFAULT 60, p_difficulty text DEFAULT 'medium'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_target uuid; v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para retar a un amigo.';
  end if;
  if p_duration not in (30, 60) then raise exception 'Duración no válida.'; end if;
  if p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'Dificultad no válida.';
  end if;
  select p.id into v_target from public.profiles p
   where lower(p.username) = lower(trim(coalesce(p_username, ''))) limit 1;
  if v_target is null or v_target = auth.uid() then
    raise exception 'Jugador no válido.';
  end if;
  if not exists (select 1 from public.basketball_friends f
                  where f.user_low = least(auth.uid(), v_target)
                    and f.user_high = greatest(auth.uid(), v_target)) then
    raise exception 'Solo puedes retar a jugadores que sean tus amigos.';
  end if;
  -- Serializa retos de la misma pareja: sin lock, dos llamadas a la
  -- vez pasaban a la vez el "ya tienes un reto pendiente" y el tope
  -- de 10 pendientes (no hay indice unico: las semifinales de torneo
  -- insertan retos de la misma pareja por otra via).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(
    'basketball_duel_challenge:' ||
    least(auth.uid(), v_target)::text || ':' ||
    greatest(auth.uid(), v_target)::text));
  if exists (select 1 from public.basketball_duel_challenges d
              where d.challenger_id = auth.uid() and d.opponent_id = v_target
                and d.status = 'pending' and d.expires_at > now()) then
    raise exception 'Ya tienes un reto pendiente contra este jugador.';
  end if;
  if exists (select 1 from public.basketball_duel_challenges d
              where d.challenger_id = v_target and d.opponent_id = auth.uid()
                and d.status = 'pending' and d.expires_at > now()) then
    raise exception 'Este jugador ya te ha retado: acepta su reto en tus retos recibidos.';
  end if;
  if exists (select 1 from public.basketball_duel_challenges d
              where d.challenger_id = auth.uid() and d.opponent_id = v_target
                and d.status in ('declined', 'expired')
                and coalesce(d.responded_at, d.expires_at)
                    > now() - interval '24 hours') then
    raise exception 'Este jugador no aceptó tu ultimo reto: espera 24 horas antes de volver a retarle.';
  end if;
  if (select count(*) from public.basketball_duel_challenges d
       where d.challenger_id = auth.uid() and d.status = 'pending'
         and d.expires_at > now()) >= 10 then
    raise exception 'Tienes 10 retos pendientes: espera a que respondan antes de enviar más.';
  end if;
  insert into public.basketball_duel_challenges(
    challenger_id, opponent_id, duration_seconds, difficulty)
  values (auth.uid(), v_target, p_duration::smallint, p_difficulty)
  returning id into v_id;
  return jsonb_build_object('challenge_id', v_id, 'sent', true);
end;
$function$;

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
  -- Serializa la creacion por creador: sin lock, llamadas a la vez
  -- pasaban a la vez el tope de 3 torneos en curso.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(
    'basketball_friend_tournament:' || v_uid::text));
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

CREATE OR REPLACE FUNCTION public.guard_live_chat_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Enlaces con y sin esquema: bit.ly/..., t.me/... o casino.top
  -- no llevan https:// ni www. y pasaban el freno de spam. La URL
  -- completa se consume entera para no contar su dominio dos veces.
  link_count := (
    select count(*) from pg_catalog.regexp_matches(
      lower(new.message),
      '(https?://[^[:space:]]+|www\.[^[:space:]]+|[a-z0-9][a-z0-9-]*\.(com|es|net|org|io|ly|me|gg|xyz|top|info|club|site|online|bet|casino)(/[^[:space:]]*)?)',
      'g'));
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

CREATE OR REPLACE FUNCTION public.career_apply_weekly_training(p_save_id uuid, p_player_id uuid, p_week_start date, p_fitness smallint, p_focus text, p_progress_gain integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_development jsonb;
  v_save public.career_saves%rowtype;
  v_current_fitness integer;
  v_expected_week date;
  v_progress integer;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión autenticada';
  end if;
  if p_fitness is null or p_fitness < 20 or p_fitness > 100
     or p_progress_gain is null
     or p_progress_gain < 0 or p_progress_gain > 4 then
    raise exception 'Valores de entrenamiento no válidos';
  end if;
  if coalesce(p_focus, '') not in (
    'balanced', 'technical', 'physical', 'tactical', 'goalkeeping',
    'pace', 'strength', 'stamina', 'shooting', 'passing', 'dribbling',
    'defending', 'attacking', 'defensive') then
    raise exception 'Enfoque de entrenamiento no válido';
  end if;

  select * into v_save from public.career_saves
   where id = p_save_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'La partida no pertenece al usuario';
  end if;
  v_expected_week := (date_trunc('week', v_save.game_date::timestamp))::date;
  if p_week_start is distinct from v_expected_week then
    raise exception 'La semana de entrenamiento no coincide con la fecha de la partida';
  end if;

  select development, coalesce(fitness, 100)
    into v_development, v_current_fitness
    from public.career_save_players
   where id = p_player_id and save_id = p_save_id
   for update;
  if not found then
    raise exception 'Jugador no encontrado en esta partida';
  end if;
  if p_fitness > least(100, v_current_fitness + 14)
     or p_fitness < greatest(20, v_current_fitness - 30) then
    raise exception 'Cambio de forma no válido para una semana de entrenamiento';
  end if;

  v_development := coalesce(v_development, '{}'::jsonb);
  if coalesce(v_development->'trainingWeeksApplied', '[]'::jsonb)
       ? p_week_start::text then
    return false;
  end if;
  v_progress := case
    when coalesce(v_development->>'progress_points', '') ~ '^-?[0-9]+$'
      then (v_development->>'progress_points')::integer else 0 end;

  update public.career_save_players
     set fitness = p_fitness,
         development = jsonb_set(
           jsonb_set(
             jsonb_set(v_development, '{training_focus}',
                       to_jsonb(p_focus), true),
             '{progress_points}',
             to_jsonb(least(100000,
              greatest(0, v_progress + p_progress_gain))), true),
           '{trainingWeeksApplied}',
           -- Solo las ultimas 60 semanas: el array crecia sin tope
           -- dentro del cap de 4096 B de development y a las ~250
           -- semanas el UPDATE empezaba a fallar por constraint,
           -- rompiendo el entrenamiento de partidas largas. La
           -- semana que se protege de duplicado es la actual.
           (select coalesce(jsonb_agg(w order by ord), '[]'::jsonb)
              from (select w, ord from jsonb_array_elements_text(
                      coalesce(v_development->'trainingWeeksApplied',
                               '[]'::jsonb)
                      || to_jsonb(p_week_start::text))
                    with ordinality as e(w, ord)
                    order by ord desc limit 60) ultimas),
           true)
   where id = p_player_id and save_id = p_save_id;
  return true;
end;
$function$;

revoke all on function public.basketball_create_duel_challenge(text, integer, text) from public, anon;
grant execute on function public.basketball_create_duel_challenge(text, integer, text) to authenticated;
revoke all on function public.basketball_create_friend_tournament(text, text[]) from public, anon;
grant execute on function public.basketball_create_friend_tournament(text, text[]) to authenticated;
revoke all on function public.guard_live_chat_message() from public, anon, authenticated;
revoke all on function public.career_apply_weekly_training(uuid, uuid, date, smallint, text, integer) from public, anon;
grant execute on function public.career_apply_weekly_training(uuid, uuid, date, smallint, text, integer) to authenticated;
