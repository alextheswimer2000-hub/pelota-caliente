-- Juegos: integridad y anti-bloqueo (Basket Arena, Fantasy, Modo Carrera).
--
-- Problemas reales auditados en producción el 2026-12-20:
-- 1. Un duelo empezado quedaba colgado para siempre si un jugador no enviaba
--    su resultado: sin cierre, sin ELO y con el torneo de amigos bloqueado.
-- 2. Rechazar o dejar caducar el reto de una semifinal/final dejaba el
--    torneo de amigos bloqueado (y el "expired" se revertía al lanzar la
--    excepción después del update, asi que ni siquiera persistia).
-- 3. basketball_duel_submit_result devolvia winner_id (UUID del rival) y
--    basketball_duel_match_hub enseñaba el marcador rival antes de jugar y
--    devolvia todos los duelos/torneos históricos sin límite.
-- 4. Sin frenos de spam: solicitudes de amistad, retos, torneos y ligas
--    Fantasy ilimitados, reenvio inmediato tras un rechazo y nombre de liga
--    Fantasy sin longitud máxima en servidor (la UI ya limita a 40).
-- 5. career_apply_weekly_training aceptaba cualquier semana (pasada o
--    futura) y hasta +20 de progreso por llamada: se podia farmear
--    progresión y poner fitness 100 repitiendo semanas inventadas.
-- 6. Partidas de Carrera ilimitadas por usuario (cada una siembra miles de
--    filas): tope generoso de 20.
--
-- Rollback: restaurar las definiciones anteriores de las funciones
-- reemplazadas (basketball_duel_submit_result, basketball_reply_duel_challenge,
-- basketball_duel_hub, basketball_duel_match_hub,
-- basketball_friend_tournament_status, basketball_send_friend_request,
-- basketball_create_duel_challenge, basketball_create_friend_tournament,
-- create_fantasy_league, join_fantasy_league, career_apply_weekly_training,
-- private.basketball_friend_tournament_on_duel_complete), borrar
-- basketball_duel_claim_timeout, private.basketball_finalize_duel,
-- private.basketball_tournament_forfeit_match y el trigger
-- career_saves_cap_before_insert, y devolver search_path=public a
-- career_apply_fixture_club_result. No se borra ni se altera ningun dato.

begin;

-- ---------------------------------------------------------------------------
-- Basket: cierre unico de duelo (ELO) reutilizado por submit y por timeout.
-- ---------------------------------------------------------------------------
create or replace function private.basketball_finalize_duel(
  p_match_id uuid,
  p_forfeit_winner uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_m public.basketball_duel_matches%rowtype;
  v_a integer;
  v_b integer;
  v_winner uuid;
  v_rating_a integer;
  v_rating_b integer;
  v_delta_a integer;
  v_delta_b integer;
  v_actual numeric;
  v_expected numeric;
  v_outcome_a text;
  v_outcome_b text;
begin
  select * into v_m from public.basketball_duel_matches
   where id = p_match_id for update;
  if not found then
    raise exception 'Enfrentamiento no encontrado.';
  end if;

  select score into v_a from public.basketball_duel_results
   where match_id = p_match_id and user_id = v_m.player_one;
  select score into v_b from public.basketball_duel_results
   where match_id = p_match_id and user_id = v_m.player_two;

  if v_m.status = 'completed' then
    return jsonb_build_object(
      'completed', true, 'already_completed', true,
      'player_one_score', v_a, 'player_two_score', v_b,
      'draw', v_a is not distinct from v_b);
  end if;
  if v_a is null or v_b is null then
    return jsonb_build_object('completed', false);
  end if;
  if p_forfeit_winner is not null
     and p_forfeit_winner not in (v_m.player_one, v_m.player_two) then
    raise exception 'Ganador por incomparecencia no válido.';
  end if;

  v_winner := coalesce(p_forfeit_winner,
    case when v_a > v_b then v_m.player_one
         when v_b > v_a then v_m.player_two else null end);

  insert into public.basketball_duel_ratings(user_id)
  values (v_m.player_one), (v_m.player_two)
  on conflict (user_id) do nothing;
  perform 1 from public.basketball_duel_ratings
   where user_id in (v_m.player_one, v_m.player_two)
   order by user_id for update;

  select rating into v_rating_a from public.basketball_duel_ratings
   where user_id = v_m.player_one;
  select rating into v_rating_b from public.basketball_duel_ratings
   where user_id = v_m.player_two;
  v_actual := case when v_winner = v_m.player_one then 1
                   when v_winner is null then 0.5 else 0 end;
  v_expected := 1 / (1 + power(10::numeric, (v_rating_b - v_rating_a)::numeric / 400));
  v_delta_a := round(32 * (v_actual - v_expected))::integer;
  v_delta_b := -v_delta_a;
  v_outcome_a := case when v_winner = v_m.player_one then 'win'
                      when v_winner is null then 'draw' else 'loss' end;
  v_outcome_b := case when v_winner = v_m.player_two then 'win'
                      when v_winner is null then 'draw' else 'loss' end;

  update public.basketball_duel_ratings
     set rating = greatest(100, rating + v_delta_a),
         peak_rating = greatest(peak_rating, greatest(100, rating + v_delta_a)),
         games = games + 1,
         wins = wins + (case when v_outcome_a = 'win' then 1 else 0 end),
         losses = losses + (case when v_outcome_a = 'loss' then 1 else 0 end),
         draws = draws + (case when v_outcome_a = 'draw' then 1 else 0 end),
         updated_at = now()
   where user_id = v_m.player_one;

  update public.basketball_duel_ratings
     set rating = greatest(100, rating + v_delta_b),
         peak_rating = greatest(peak_rating, greatest(100, rating + v_delta_b)),
         games = games + 1,
         wins = wins + (case when v_outcome_b = 'win' then 1 else 0 end),
         losses = losses + (case when v_outcome_b = 'loss' then 1 else 0 end),
         draws = draws + (case when v_outcome_b = 'draw' then 1 else 0 end),
         updated_at = now()
   where user_id = v_m.player_two;

  insert into public.basketball_duel_rating_history(
    match_id, user_id, rating_before, rating_after, rating_delta,
    opponent_rating_before, outcome)
  values
    (p_match_id, v_m.player_one, v_rating_a,
     greatest(100, v_rating_a + v_delta_a),
     greatest(100, v_rating_a + v_delta_a) - v_rating_a, v_rating_b, v_outcome_a),
    (p_match_id, v_m.player_two, v_rating_b,
     greatest(100, v_rating_b + v_delta_b),
     greatest(100, v_rating_b + v_delta_b) - v_rating_b, v_rating_a, v_outcome_b)
  on conflict (match_id, user_id) do nothing;

  update public.basketball_duel_matches
     set status = 'completed' where id = p_match_id;

  return jsonb_build_object(
    'completed', true, 'already_completed', false,
    'player_one_score', v_a, 'player_two_score', v_b,
    'winner_id', v_winner, 'draw', v_winner is null,
    'rating_one', greatest(100, v_rating_a + v_delta_a),
    'delta_one', greatest(100, v_rating_a + v_delta_a) - v_rating_a,
    'rating_two', greatest(100, v_rating_b + v_delta_b),
    'delta_two', greatest(100, v_rating_b + v_delta_b) - v_rating_b);
end;
$function$;

revoke all on function private.basketball_finalize_duel(uuid, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Basket: avance de torneo por incomparecencia/rechazo/caducidad.
-- Idempotente y serializado con el trigger de fin de duelo (ambos bloquean
-- la fila del torneo antes de crear la final o pagar la recompensa).
-- ---------------------------------------------------------------------------
create or replace function private.basketball_tournament_forfeit_match(
  p_tournament_match_id uuid,
  p_winner uuid
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_tm public.basketball_friend_tournament_matches%rowtype;
  v_tournament_status text;
  v_p1 uuid;
  v_p2 uuid;
  v_challenge uuid;
begin
  select tournament_id into v_tm.tournament_id
    from public.basketball_friend_tournament_matches
   where id = p_tournament_match_id;
  if not found then return false; end if;

  select status into v_tournament_status
    from public.basketball_friend_tournaments
   where id = v_tm.tournament_id for update;
  if v_tournament_status in ('completed', 'cancelled') then return false; end if;

  select * into v_tm from public.basketball_friend_tournament_matches
   where id = p_tournament_match_id for update;
  if v_tm.status = 'completed' then return false; end if;
  if p_winner not in (v_tm.player_one, v_tm.player_two) then
    raise exception 'Ganador de torneo no válido.';
  end if;

  update public.basketball_friend_tournament_matches
     set winner_id = p_winner, status = 'completed'
   where id = v_tm.id;

  if v_tm.round = 'semifinal' then
    if (select count(*) from public.basketball_friend_tournament_matches
         where tournament_id = v_tm.tournament_id
           and round = 'semifinal' and status = 'completed') = 2
       and not exists (select 1 from public.basketball_friend_tournament_matches
                        where tournament_id = v_tm.tournament_id
                          and round = 'final') then
      select winner_id into v_p1 from public.basketball_friend_tournament_matches
       where tournament_id = v_tm.tournament_id and round = 'semifinal' and slot = 1;
      select winner_id into v_p2 from public.basketball_friend_tournament_matches
       where tournament_id = v_tm.tournament_id and round = 'semifinal' and slot = 2;
      if v_p1 is not null and v_p2 is not null then
        insert into public.basketball_duel_challenges(
          challenger_id, opponent_id, duration_seconds, difficulty)
        values (v_p1, v_p2, 60, 'medium') returning id into v_challenge;
        insert into public.basketball_friend_tournament_matches(
          tournament_id, round, slot, player_one, player_two, challenge_id, status)
        values (v_tm.tournament_id, 'final', 1, v_p1, v_p2, v_challenge,
                'challenge_sent');
        update public.basketball_friend_tournaments
           set status = 'final', updated_at = now()
         where id = v_tm.tournament_id;
      end if;
    end if;
  else
    update public.basketball_friend_tournament_players
       set status = case when user_id = p_winner then 'champion' else 'eliminated' end
     where tournament_id = v_tm.tournament_id;
    update public.basketball_friend_tournaments
       set status = 'completed', updated_at = now()
     where id = v_tm.tournament_id;
    insert into public.basketball_profiles(user_id, coins)
    select p_winner, reward_coins from public.basketball_friend_tournaments
     where id = v_tm.tournament_id
    on conflict (user_id) do update
      set coins = public.basketball_profiles.coins + excluded.coins,
          updated_at = now();
  end if;
  return true;
end;
$function$;

revoke all on function private.basketball_tournament_forfeit_match(uuid, uuid)
  from public, anon, authenticated;

-- Trigger de fin de duelo: misma logica, pero bloqueando el torneo y sin
-- duplicar final ni recompensa si el otro camino (forfeit) llego antes.
create or replace function private.basketball_friend_tournament_on_duel_complete()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_tm public.basketball_friend_tournament_matches%rowtype;
  v_winner uuid;
  v_score1 integer; v_score2 integer;
  v_shots1 integer; v_shots2 integer;
  v_streak1 integer; v_streak2 integer;
  v_time1 timestamptz; v_time2 timestamptz;
  v_challenge uuid; v_p1 uuid; v_p2 uuid;
  v_tournament_status text;
begin
  if new.status <> 'completed' or old.status = 'completed' then return new; end if;
  select * into v_tm from public.basketball_friend_tournament_matches
   where duel_match_id = new.id;
  if not found or v_tm.status = 'completed' then return new; end if;

  select status into v_tournament_status
    from public.basketball_friend_tournaments
   where id = v_tm.tournament_id for update;
  if v_tournament_status in ('completed', 'cancelled') then return new; end if;

  select * into v_tm from public.basketball_friend_tournament_matches
   where id = v_tm.id for update;
  if v_tm.status = 'completed' then return new; end if;

  select score, shots, best_streak, submitted_at
    into v_score1, v_shots1, v_streak1, v_time1
    from public.basketball_duel_results
   where match_id = new.id and user_id = v_tm.player_one;
  select score, shots, best_streak, submitted_at
    into v_score2, v_shots2, v_streak2, v_time2
    from public.basketball_duel_results
   where match_id = new.id and user_id = v_tm.player_two;
  if v_score1 is null or v_score2 is null then return new; end if;

  v_winner := case
    when v_score1 > v_score2 then v_tm.player_one
    when v_score2 > v_score1 then v_tm.player_two
    when v_score1 * greatest(v_shots2, 1) > v_score2 * greatest(v_shots1, 1)
      then v_tm.player_one
    when v_score2 * greatest(v_shots1, 1) > v_score1 * greatest(v_shots2, 1)
      then v_tm.player_two
    when v_streak1 > v_streak2 then v_tm.player_one
    when v_streak2 > v_streak1 then v_tm.player_two
    when v_time1 < v_time2 then v_tm.player_one
    when v_time2 < v_time1 then v_tm.player_two
    else least(v_tm.player_one, v_tm.player_two) end;

  update public.basketball_friend_tournament_matches
     set duel_match_id = new.id, winner_id = v_winner, status = 'completed'
   where id = v_tm.id;

  if v_tm.round = 'semifinal' then
    if (select count(*) from public.basketball_friend_tournament_matches
         where tournament_id = v_tm.tournament_id
           and round = 'semifinal' and status = 'completed') = 2
       and not exists (select 1 from public.basketball_friend_tournament_matches
                        where tournament_id = v_tm.tournament_id
                          and round = 'final') then
      select winner_id into v_p1 from public.basketball_friend_tournament_matches
       where tournament_id = v_tm.tournament_id and round = 'semifinal' and slot = 1;
      select winner_id into v_p2 from public.basketball_friend_tournament_matches
       where tournament_id = v_tm.tournament_id and round = 'semifinal' and slot = 2;
      if v_p1 is not null and v_p2 is not null then
        insert into public.basketball_duel_challenges(
          challenger_id, opponent_id, duration_seconds, difficulty)
        values (v_p1, v_p2, 60, 'medium') returning id into v_challenge;
        insert into public.basketball_friend_tournament_matches(
          tournament_id, round, slot, player_one, player_two, challenge_id, status)
        values (v_tm.tournament_id, 'final', 1, v_p1, v_p2, v_challenge,
                'challenge_sent');
        update public.basketball_friend_tournaments
           set status = 'final', updated_at = now()
         where id = v_tm.tournament_id;
      end if;
    end if;
  else
    update public.basketball_friend_tournament_players
       set status = case when user_id = v_winner then 'champion' else 'eliminated' end
     where tournament_id = v_tm.tournament_id;
    update public.basketball_friend_tournaments
       set status = 'completed', updated_at = now()
     where id = v_tm.tournament_id;
    insert into public.basketball_profiles(user_id, coins)
    select v_winner, reward_coins from public.basketball_friend_tournaments
     where id = v_tm.tournament_id
    on conflict (user_id) do update
      set coins = public.basketball_profiles.coins + excluded.coins,
          updated_at = now();
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Basket: enviar resultado (sin devolver el UUID del rival).
-- ---------------------------------------------------------------------------
create or replace function public.basketball_duel_submit_result(
  p_match_id uuid, p_score integer, p_shots integer, p_best_streak integer
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_elapsed numeric;
  v_max_shots integer;
  v_server_validated boolean := false;
  v_enforce_from timestamptz;
  v_final jsonb;
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  select * into v_m from public.basketball_duel_matches
   where id = p_match_id and v_uid in (player_one, player_two)
   for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status not in ('playing', 'completed') or v_m.start_at is null then
    raise exception 'El duelo todavía no ha comenzado.';
  end if;
  if clock_timestamp() < v_m.start_at + make_interval(secs => v_m.duration_seconds - 3) then
    raise exception 'El tiempo de juego todavía no ha terminado.';
  end if;

  if exists (select 1 from public.basketball_duel_shots
              where match_id = p_match_id and user_id = v_uid) then
    select count(*)::integer, count(*) filter (where made)::integer
      into p_shots, p_score
      from public.basketball_duel_shots
     where match_id = p_match_id and user_id = v_uid;
    select coalesce(max(streak_len), 0)::integer into p_best_streak from (
      select count(*) as streak_len from (
        select seq, made, seq - row_number() over (order by seq) as grp
          from public.basketball_duel_shots
         where match_id = p_match_id and user_id = v_uid and made
      ) s group by grp
    ) t;
    v_server_validated := true;
  elsif coalesce(p_score, -1) = 0 and coalesce(p_shots, -1) = 0 then
    p_best_streak := 0;
    v_server_validated := true;
  else
    select enforce_from into v_enforce_from
      from public.basketball_duel_shot_enforcement where id;
    if v_enforce_from is not null
       and clock_timestamp() >= v_enforce_from
       and not (v_m.start_at < v_enforce_from
                and clock_timestamp() < v_enforce_from + interval '2 hours') then
      raise exception 'Duelo sin tiros registrados en el servidor. Actualiza la página y vuelve a jugar el duelo.';
    end if;
  end if;

  if p_score is null or p_shots is null or p_best_streak is null
     or p_score < 0 or p_shots < p_score
     or p_best_streak < 0 or p_best_streak > p_score then
    raise exception 'Resultado no válido.';
  end if;

  v_elapsed := least(v_m.duration_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_m.start_at))));
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;
  if p_shots > v_max_shots then
    raise exception 'Resultado no válido: número de tiros incompatible con la duración del duelo.';
  end if;

  if exists (select 1 from public.basketball_duel_results
              where match_id = p_match_id and user_id = v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;

  insert into public.basketball_duel_results(match_id, user_id, score, shots, best_streak)
  values (p_match_id, v_uid, p_score, p_shots, p_best_streak);

  v_final := private.basketball_finalize_duel(p_match_id);
  if coalesce((v_final->>'completed')::boolean, false) then
    return jsonb_build_object(
      'submitted', true, 'completed', true,
      'my_score', p_score, 'my_shots', p_shots, 'my_best_streak', p_best_streak,
      'server_validated', v_server_validated,
      'player_one_score', (v_final->>'player_one_score')::integer,
      'player_two_score', (v_final->>'player_two_score')::integer,
      'winner_is_me', (v_final->>'winner_id')::uuid = v_uid,
      'draw', coalesce((v_final->>'draw')::boolean, false),
      'rating_updated', true,
      'my_rating', case when v_uid = v_m.player_one
                        then (v_final->>'rating_one')::integer
                        else (v_final->>'rating_two')::integer end,
      'my_rating_delta', case when v_uid = v_m.player_one
                        then (v_final->>'delta_one')::integer
                        else (v_final->>'delta_two')::integer end);
  end if;

  return jsonb_build_object(
    'submitted', true, 'completed', false, 'waiting_for_opponent', true,
    'my_score', p_score, 'my_shots', p_shots, 'my_best_streak', p_best_streak,
    'server_validated', v_server_validated);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Basket: cerrar un duelo colgado.
-- - En juego, con mi resultado enviado y 10 min de gracia tras el final:
--   el rival ausente pierde por incomparecencia (0 tiros) y se aplica ELO.
-- - En juego sin ningun resultado tras la gracia: se cancela (y el torneo).
-- - Sala sin empezar de mas de 7 dias: si solo entro uno, avanza en el
--   torneo; si entraron ambos o ninguno, se cancela sin tocar el ELO.
-- ---------------------------------------------------------------------------
create or replace function public.basketball_duel_claim_timeout(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_mine integer;
  v_opponent integer;
  v_opponent_id uuid;
  v_tm_id uuid;
  v_final jsonb;
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  select * into v_m from public.basketball_duel_matches
   where id = p_match_id and v_uid in (player_one, player_two)
   for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status in ('completed', 'cancelled') then
    raise exception 'Este enfrentamiento ya ha terminado.';
  end if;
  v_opponent_id := case when v_uid = v_m.player_one
                        then v_m.player_two else v_m.player_one end;
  select id into v_tm_id from public.basketball_friend_tournament_matches
   where duel_match_id = p_match_id;

  if v_m.status = 'playing' then
    if v_m.start_at is null
       or clock_timestamp() < v_m.start_at
            + make_interval(secs => v_m.duration_seconds + 600) then
      raise exception 'Todavía no se puede cerrar: el rival tiene 10 minutos de gracia tras el final del duelo.';
    end if;
    select score into v_mine from public.basketball_duel_results
     where match_id = p_match_id and user_id = v_uid;
    select score into v_opponent from public.basketball_duel_results
     where match_id = p_match_id and user_id = v_opponent_id;

    if v_mine is not null and v_opponent is null then
      insert into public.basketball_duel_results(match_id, user_id, score, shots, best_streak)
      values (p_match_id, v_opponent_id, 0, 0, 0)
      on conflict (match_id, user_id) do nothing;
      v_final := private.basketball_finalize_duel(p_match_id, v_uid);
      return jsonb_build_object(
        'completed', true, 'timeout', true, 'winner_is_me', true,
        'my_score', v_mine, 'opponent_score', 0,
        'my_rating', case when v_uid = v_m.player_one
                          then (v_final->>'rating_one')::integer
                          else (v_final->>'rating_two')::integer end,
        'my_rating_delta', case when v_uid = v_m.player_one
                          then (v_final->>'delta_one')::integer
                          else (v_final->>'delta_two')::integer end);
    elsif v_mine is null and v_opponent is not null then
      raise exception 'Tu rival ya envió su resultado: envia el tuyo o espera a que cierre el duelo.';
    elsif v_mine is null and v_opponent is null then
      update public.basketball_duel_matches
         set status = 'cancelled' where id = p_match_id;
      if v_tm_id is not null then
        update public.basketball_friend_tournament_matches
           set status = 'completed', winner_id = null where id = v_tm_id;
        update public.basketball_friend_tournaments t
           set status = 'cancelled', updated_at = now()
          from public.basketball_friend_tournament_matches tm
         where tm.id = v_tm_id and t.id = tm.tournament_id
           and t.status not in ('completed', 'cancelled');
      end if;
      return jsonb_build_object('completed', false, 'cancelled', true,
                                'timeout', true);
    else
      v_final := private.basketball_finalize_duel(p_match_id);
      return jsonb_build_object('completed', true, 'timeout', false,
                                'my_score', v_mine,
                                'opponent_score', v_opponent);
    end if;
  end if;

  -- Sala waiting/ready caducada.
  if v_m.created_at > now() - interval '7 days' then
    raise exception 'La sala todavía no ha caducado: se puede cerrar a los 7 días sin empezar.';
  end if;
  update public.basketball_duel_matches
     set status = 'cancelled' where id = p_match_id;
  if v_tm_id is not null then
    if v_m.player_one_joined <> v_m.player_two_joined then
      perform private.basketball_tournament_forfeit_match(
        v_tm_id,
        case when v_m.player_one_joined then v_m.player_one else v_m.player_two end);
    else
      update public.basketball_friend_tournament_matches
         set status = 'completed', winner_id = null where id = v_tm_id;
      update public.basketball_friend_tournaments t
         set status = 'cancelled', updated_at = now()
        from public.basketball_friend_tournament_matches tm
       where tm.id = v_tm_id and t.id = tm.tournament_id
         and t.status not in ('completed', 'cancelled');
    end if;
  end if;
  return jsonb_build_object('completed', false, 'cancelled', true,
                            'timeout', true);
end;
$function$;

revoke all on function public.basketball_duel_claim_timeout(uuid)
  from public, anon;
grant execute on function public.basketball_duel_claim_timeout(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Basket: responder a un reto. Rechazar/caducar un reto de torneo hace
-- avanzar al retador; la caducidad ya no se revierte con una excepción.
-- ---------------------------------------------------------------------------
create or replace function public.basketball_reply_duel_challenge(
  p_challenge_id uuid, p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ch public.basketball_duel_challenges%rowtype;
  v_match uuid;
  v_tm_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  if p_accept is null then raise exception 'Respuesta no válida.'; end if;
  select * into v_ch from public.basketball_duel_challenges
   where id = p_challenge_id and opponent_id = auth.uid() for update;
  if not found or v_ch.status <> 'pending' then
    raise exception 'Este reto ya no esta disponible.';
  end if;
  select id into v_tm_id from public.basketball_friend_tournament_matches
   where challenge_id = p_challenge_id;

  if v_ch.expires_at <= now() then
    update public.basketball_duel_challenges
       set status = 'expired', responded_at = now() where id = p_challenge_id;
    if v_tm_id is not null then
      perform private.basketball_tournament_forfeit_match(
        v_tm_id, v_ch.challenger_id);
    end if;
    return jsonb_build_object('accepted', false, 'expired', true);
  end if;

  if p_accept then
    insert into public.basketball_duel_matches(
      challenge_id, player_one, player_two, duration_seconds, difficulty)
    values (v_ch.id, v_ch.challenger_id, v_ch.opponent_id,
            v_ch.duration_seconds, v_ch.difficulty)
    on conflict (challenge_id) do update set challenge_id = excluded.challenge_id
    returning id into v_match;
    update public.basketball_duel_challenges
       set status = 'accepted', responded_at = now(), match_id = v_match
     where id = p_challenge_id;
    update public.basketball_friend_tournament_matches
       set duel_match_id = v_match, status = 'challenge_sent'
     where challenge_id = p_challenge_id;
  else
    update public.basketball_duel_challenges
       set status = 'declined', responded_at = now() where id = p_challenge_id;
    if v_tm_id is not null then
      perform private.basketball_tournament_forfeit_match(
        v_tm_id, v_ch.challenger_id);
    end if;
  end if;
  return jsonb_build_object('accepted', p_accept, 'match_id', v_match);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Basket: hubs con límites, caducidad en ambos sentidos y sin ensenar el
-- marcador rival antes de haber enviado el propio.
-- ---------------------------------------------------------------------------
create or replace function public.basketball_duel_hub()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_expired record;
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;

  for v_expired in
    select d.id, d.challenger_id, tm.id as tournament_match_id
      from public.basketball_duel_challenges d
      left join public.basketball_friend_tournament_matches tm
        on tm.challenge_id = d.id
     where d.status = 'pending' and d.expires_at <= now()
       and v_uid in (d.challenger_id, d.opponent_id)
     for update of d
  loop
    update public.basketball_duel_challenges
       set status = 'expired', responded_at = now()
     where id = v_expired.id;
    if v_expired.tournament_match_id is not null then
      perform private.basketball_tournament_forfeit_match(
        v_expired.tournament_match_id, v_expired.challenger_id);
    end if;
  end loop;

  return jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(row_data order by created_at desc) from (
        select jsonb_build_object(
                 'id', d.id, 'username', p.username,
                 'duration', d.duration_seconds, 'difficulty', d.difficulty,
                 'created_at', d.created_at) as row_data,
               d.created_at
          from public.basketball_duel_challenges d
          join public.profiles p on p.id = d.challenger_id
         where d.opponent_id = v_uid and d.status = 'pending'
           and d.expires_at > now()
         order by d.created_at desc limit 50) incoming_rows), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(row_data order by created_at desc) from (
        select jsonb_build_object(
                 'username', p.username, 'duration', d.duration_seconds,
                 'difficulty', d.difficulty, 'status', d.status,
                 'created_at', d.created_at) as row_data,
               d.created_at
          from public.basketball_duel_challenges d
          join public.profiles p on p.id = d.opponent_id
         where d.challenger_id = v_uid
           and d.created_at > now() - interval '30 days'
         order by d.created_at desc limit 50) outgoing_rows), '[]'::jsonb));
end;
$function$;

create or replace function public.basketball_duel_match_hub()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
from (
  select jsonb_build_object(
           'id', m.id, 'opponent', p.username,
           'duration', m.duration_seconds, 'difficulty', m.difficulty,
           'status', m.status,
           'mine_joined', case when m.player_one = auth.uid()
                               then m.player_one_joined
                               else m.player_two_joined end,
           'opponent_joined', case when m.player_one = auth.uid()
                                   then m.player_two_joined
                                   else m.player_one_joined end,
           'start_at', m.start_at,
           'my_score', mine.score,
           'opponent_score', case
             when m.status = 'completed' or mine.score is not null
               then rival.score else null end,
           'created_at', m.created_at) as row_data,
         m.created_at
    from public.basketball_duel_matches m
    join public.profiles p
      on p.id = case when m.player_one = auth.uid()
                     then m.player_two else m.player_one end
    left join public.basketball_duel_results mine
      on mine.match_id = m.id and mine.user_id = auth.uid()
    left join public.basketball_duel_results rival
      on rival.match_id = m.id and rival.user_id <> auth.uid()
   where auth.uid() in (m.player_one, m.player_two)
     and m.status <> 'cancelled'
   order by m.created_at desc
   limit 50
) match_rows;
$function$;

create or replace function public.basketball_friend_tournament_status()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
from (
  select jsonb_build_object(
           'id', t.id, 'name', t.name, 'status', t.status,
           'created_at', t.created_at, 'creator', cp.username,
           'reward_coins', t.reward_coins,
           'players', (select coalesce(jsonb_agg(jsonb_build_object(
                          'username', p.username, 'seed', tp.seed,
                          'status', tp.status,
                          'is_me', tp.user_id = auth.uid())
                          order by tp.seed), '[]'::jsonb)
                         from public.basketball_friend_tournament_players tp
                         join public.profiles p on p.id = tp.user_id
                        where tp.tournament_id = t.id),
           'matches', (select coalesce(jsonb_agg(jsonb_build_object(
                          'round', m.round, 'slot', m.slot,
                          'player_one', p1.username,
                          'player_two', p2.username, 'status', m.status,
                          'winner', pw.username,
                          'score_one', (select r.score
                                          from public.basketball_duel_results r
                                         where r.match_id = m.duel_match_id
                                           and r.user_id = m.player_one),
                          'score_two', (select r.score
                                          from public.basketball_duel_results r
                                         where r.match_id = m.duel_match_id
                                           and r.user_id = m.player_two))
                          order by case m.round when 'semifinal' then 1 else 2 end,
                                   m.slot), '[]'::jsonb)
                         from public.basketball_friend_tournament_matches m
                         join public.profiles p1 on p1.id = m.player_one
                         join public.profiles p2 on p2.id = m.player_two
                         left join public.profiles pw on pw.id = m.winner_id
                        where m.tournament_id = t.id)) as row_data,
         t.created_at
    from public.basketball_friend_tournaments t
    join public.basketball_friend_tournament_players mine
      on mine.tournament_id = t.id and mine.user_id = auth.uid()
    join public.profiles cp on cp.id = t.creator_id
   where auth.uid() is not null
   order by t.created_at desc
   limit 20
) tournament_rows;
$function$;

-- ---------------------------------------------------------------------------
-- Basket: frenos anti-spam de amigos, retos y torneos.
-- ---------------------------------------------------------------------------
create or replace function public.basketball_send_friend_request(p_username text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_target uuid; v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para añadir amigos.';
  end if;
  if length(trim(coalesce(p_username, ''))) < 3 then
    raise exception 'Introduce un nombre de usuario de al menos 3 caracteres.';
  end if;
  select p.id into v_target from public.profiles p
   where lower(p.username) = lower(trim(p_username)) limit 1;
  if v_target is null then raise exception 'No encontramos ese jugador.'; end if;
  if v_target = auth.uid() then
    raise exception 'No puedes enviarte una solicitud a ti mismo.';
  end if;
  if exists (select 1 from public.basketball_friends f
              where f.user_low = least(auth.uid(), v_target)
                and f.user_high = greatest(auth.uid(), v_target)) then
    raise exception 'Este jugador ya está entre tus amigos.';
  end if;
  if exists (select 1 from public.basketball_friend_requests r
              where r.sender_id = v_target and r.recipient_id = auth.uid()
                and r.status = 'pending') then
    raise exception 'Este jugador ya te ha enviado una solicitud. Revisa las recibidas.';
  end if;
  if exists (select 1 from public.basketball_friend_requests r
              where r.sender_id = auth.uid() and r.recipient_id = v_target
                and r.status = 'rejected'
                and r.responded_at > now() - interval '7 days') then
    raise exception 'Este jugador rechazó tu solicitud hace poco. Espera unos días antes de volver a intentarlo.';
  end if;
  if (select count(*) from public.basketball_friend_requests r
       where r.sender_id = auth.uid() and r.status = 'pending') >= 20 then
    raise exception 'Tienes 20 solicitudes pendientes: espera a que respondan antes de enviar más.';
  end if;
  insert into public.basketball_friend_requests(sender_id, recipient_id)
  values (auth.uid(), v_target)
  on conflict (sender_id, recipient_id) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then raise exception 'Ya has enviado una solicitud pendiente.'; end if;
  return jsonb_build_object('sent', true);
end;
$function$;

create or replace function public.basketball_create_duel_challenge(
  p_username text, p_duration integer default 60, p_difficulty text default 'medium'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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

create or replace function public.basketball_create_friend_tournament(
  p_name text, p_opponents text[]
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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

-- ---------------------------------------------------------------------------
-- Fantasy: ligas privadas con nombre acotado, tope por competición y
-- tope de miembros al entrar con codigo.
-- ---------------------------------------------------------------------------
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
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;
  if length(trim(coalesce(p_name, ''))) not between 3 and 40 then
    raise exception 'El nombre debe tener entre 3 y 40 caracteres';
  end if;
  if (select count(*) from public.fantasy_leagues l
       where l.owner_id = auth.uid()
         and l.competition_slug = t.competition_slug) >= 10 then
    raise exception 'Ya has creado 10 ligas en esta competición';
  end if;
  insert into public.fantasy_leagues(competition_slug, name, owner_id, is_public)
  values (t.competition_slug, trim(p_name), auth.uid(),
          coalesce(p_is_public, false))
  returning * into new_league;
  insert into public.league_members(league_id, team_id)
  values (new_league.id, t.id);
  return jsonb_build_object(
    'success', true, 'league_id', new_league.id,
    'invite_code', new_league.invite_code, 'name', new_league.name);
end;
$function$;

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
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;
  if length(v_code) not between 6 and 20 then
    raise exception 'Código de invitación no válido';
  end if;
  select * into l from public.fantasy_leagues
   where invite_code = v_code for update;
  if not found then raise exception 'Código de invitación no válido'; end if;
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
-- Modo Carrera: entrenamiento semanal atado a la fecha de la partida.
-- La semana es el lunes de game_date, el progreso máximo del cliente es 4
-- y el fitness solo puede moverse lo que permite la formula del simulador
-- (recuperacion máxima +14, fatiga máxima -30 en una semana).
-- ---------------------------------------------------------------------------
create or replace function public.career_apply_weekly_training(
  p_save_id uuid, p_player_id uuid, p_week_start date,
  p_fitness smallint, p_focus text, p_progress_gain integer
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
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
             to_jsonb(greatest(0, v_progress + p_progress_gain)), true),
           '{trainingWeeksApplied}',
           coalesce(v_development->'trainingWeeksApplied', '[]'::jsonb)
             || to_jsonb(p_week_start::text), true)
   where id = p_player_id and save_id = p_save_id;
  return true;
end;
$function$;

revoke all on function public.career_apply_weekly_training(
  uuid, uuid, date, smallint, text, integer) from public, anon;
grant execute on function public.career_apply_weekly_training(
  uuid, uuid, date, smallint, text, integer) to authenticated;

-- La otra funcion de Carrera con search_path=public pasa a search_path vacio
-- (todo su cuerpo ya usa nombres cualificados).
alter function public.career_apply_fixture_club_result(
  uuid, uuid, integer, integer, numeric) set search_path to '';

-- Tope de partidas de Carrera por usuario.
create or replace function private.career_saves_cap()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.career_saves s
       where s.user_id = new.user_id) >= 20 then
    raise exception 'Ya tienes 20 partidas guardadas: borra una antes de crear otra';
  end if;
  return new;
end;
$function$;

revoke all on function private.career_saves_cap()
  from public, anon, authenticated;

drop trigger if exists career_saves_cap_before_insert on public.career_saves;
create trigger career_saves_cap_before_insert
  before insert on public.career_saves
  for each row execute function private.career_saves_cap();

commit;
