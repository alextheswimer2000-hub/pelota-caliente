-- Server-authoritative Basket Arena shot events.
-- Client-supplied final scores are retained in the RPC signatures for compatibility,
-- but are no longer used as the source of truth.

create table if not exists private.basketball_shot_events (
  shot_id uuid primary key default gen_random_uuid(),
  run_id uuid references public.basketball_runs(id) on delete cascade,
  match_id uuid references public.basketball_duel_matches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  shot_number integer not null check (shot_number > 0),
  aim_x double precision not null check (aim_x between 100 and 860),
  launch_vy double precision not null check (launch_vy between -1080 and -800),
  accepted_at timestamptz not null default clock_timestamp(),
  elapsed_ms integer not null check (elapsed_ms >= 0),
  made boolean not null,
  streak_after integer not null check (streak_after >= 0),
  best_streak_after integer not null check (best_streak_after >= streak_after),
  constraint basketball_shot_events_one_game check (
    (run_id is not null and match_id is null) or
    (run_id is null and match_id is not null)
  )
);

create unique index if not exists basketball_shot_events_run_sequence_uidx
  on private.basketball_shot_events (run_id, user_id, shot_number)
  where run_id is not null;
create unique index if not exists basketball_shot_events_match_sequence_uidx
  on private.basketball_shot_events (match_id, user_id, shot_number)
  where match_id is not null;
create index if not exists basketball_shot_events_run_user_idx
  on private.basketball_shot_events (run_id, user_id, shot_number desc)
  where run_id is not null;
create index if not exists basketball_shot_events_match_user_idx
  on private.basketball_shot_events (match_id, user_id, shot_number desc)
  where match_id is not null;

alter table private.basketball_shot_events enable row level security;
revoke all on table private.basketball_shot_events from public, anon, authenticated;

create or replace function public.basketball_submit_shot(
  p_shot_id uuid,
  p_run_id uuid default null,
  p_match_id uuid default null,
  p_aim_x double precision default null,
  p_launch_vy double precision default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_started_at timestamptz;
  v_duration integer;
  v_difficulty text;
  v_elapsed numeric;
  v_elapsed_ms integer;
  v_speed numeric;
  v_amp numeric;
  v_amp_y numeric;
  v_hoop_x numeric;
  v_hoop_y numeric;
  v_initial_hoop_y numeric;
  v_disc numeric;
  v_flight numeric;
  v_vx numeric;
  v_x numeric := 480;
  v_y numeric := 492;
  v_vy numeric;
  v_prev_y numeric;
  v_t numeric;
  v_dt constant numeric := 0.008;
  v_step integer;
  v_made boolean := false;
  v_last_at timestamptz;
  v_last_streak integer := 0;
  v_last_best integer := 0;
  v_shot_number integer;
  v_streak integer;
  v_best integer;
  v_shots integer;
  v_score integer;
  v_misses integer;
  v_existing private.basketball_shot_events%rowtype;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para registrar lanzamientos.';
  end if;
  if p_shot_id is null then
    raise exception 'Identificador de lanzamiento no válido.';
  end if;
  if (p_run_id is null) = (p_match_id is null) then
    raise exception 'Indica una única partida o duelo.';
  end if;
  if p_aim_x is null or p_aim_x < 100 or p_aim_x > 860
     or p_launch_vy is null or p_launch_vy < -1080 or p_launch_vy > -800 then
    raise exception 'Parámetros de lanzamiento no válidos.';
  end if;

  -- Idempotency: a retry of the same shot returns the original server result.
  select * into v_existing
  from private.basketball_shot_events
  where shot_id = p_shot_id and user_id = v_uid;
  if found then
    if (p_run_id is not null and v_existing.run_id is distinct from p_run_id)
       or (p_match_id is not null and v_existing.match_id is distinct from p_match_id) then
      raise exception 'El identificador ya pertenece a otro lanzamiento.';
    end if;
    select count(*)::integer, count(*) filter (where made)::integer,
           coalesce(max(best_streak_after),0)::integer
      into v_shots, v_score, v_best
    from private.basketball_shot_events
    where user_id = v_uid
      and ((p_run_id is not null and run_id = p_run_id)
        or (p_match_id is not null and match_id = p_match_id));
    select coalesce(streak_after,0) into v_streak
    from private.basketball_shot_events
    where user_id = v_uid
      and ((p_run_id is not null and run_id = p_run_id)
        or (p_match_id is not null and match_id = p_match_id))
    order by shot_number desc limit 1;
    return jsonb_build_object(
      'accepted',true,'duplicate',true,'made',v_existing.made,
      'shot_number',v_existing.shot_number,'shots',v_shots,'score',v_score,
      'misses',v_shots-v_score,'streak',coalesce(v_streak,0),
      'best_streak',v_best,'elapsed_ms',v_existing.elapsed_ms
    );
  end if;

  if p_run_id is not null then
    select started_at, mode_seconds, difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_runs
    where id = p_run_id and user_id = v_uid and completed_at is null
    for update;
    if not found then
      raise exception 'Partida no encontrada o ya finalizada.';
    end if;
  else
    select start_at, duration_seconds, difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_duel_matches
    where id = p_match_id
      and v_uid in (player_one, player_two)
      and status = 'playing'
    for update;
    if not found or v_started_at is null then
      raise exception 'Duelo no encontrado o no iniciado.';
    end if;
  end if;

  if v_now < v_started_at then
    raise exception 'La partida todavía no ha comenzado.';
  end if;
  v_elapsed := extract(epoch from (v_now - v_started_at));
  if v_elapsed > v_duration + 0.50 then
    raise exception 'El tiempo de juego ha terminado.';
  end if;
  v_elapsed := greatest(0, least(v_duration, v_elapsed));
  v_elapsed_ms := round(v_elapsed * 1000)::integer;

  select accepted_at, streak_after, best_streak_after
    into v_last_at, v_last_streak, v_last_best
  from private.basketball_shot_events
  where user_id = v_uid
    and ((p_run_id is not null and run_id = p_run_id)
      or (p_match_id is not null and match_id = p_match_id))
  order by shot_number desc
  limit 1;

  if v_last_at is not null and v_now - v_last_at < interval '1.20 seconds' then
    raise exception 'Espera a que termine el lanzamiento anterior.';
  end if;

  select count(*)::integer + 1 into v_shot_number
  from private.basketball_shot_events
  where user_id = v_uid
    and ((p_run_id is not null and run_id = p_run_id)
      or (p_match_id is not null and match_id = p_match_id));

  v_speed := case v_difficulty when 'easy' then 0.55 when 'medium' then 1.0 else 1.5 end;
  v_amp := case v_difficulty when 'easy' then 38 when 'medium' then 100 else 175 end;
  v_amp_y := case v_difficulty when 'easy' then 3 when 'medium' then 9 else 16 end;
  v_initial_hoop_y := 206 + sin(v_elapsed * v_speed * 0.67) * v_amp_y;
  v_disc := p_launch_vy * p_launch_vy - 2 * 1120 * (492 - v_initial_hoop_y);
  v_flight := (-p_launch_vy + sqrt(greatest(100, v_disc))) / 1120;
  v_vx := (p_aim_x - 480) / greatest(0.35, v_flight);
  v_vy := p_launch_vy;

  -- Re-run the same ballistic motion against the time-dependent moving hoop.
  -- Small fixed steps keep the decision deterministic on the server.
  for v_step in 1..250 loop
    v_t := v_step * v_dt;
    v_prev_y := v_y;
    v_x := v_x + v_vx * v_dt;
    v_y := v_y + v_vy * v_dt;
    v_vy := v_vy + 1120 * v_dt;
    v_hoop_x := 665 + sin((v_elapsed + v_t) * v_speed) * v_amp;
    v_hoop_y := 206 + sin((v_elapsed + v_t) * v_speed * 0.67) * v_amp_y;

    if v_prev_y < v_hoop_y and v_y >= v_hoop_y and v_vy > 0 then
      v_made := abs(v_x - (v_hoop_x + 12)) < (104 * 0.43);
      exit;
    end if;
    if v_t >= 1.8 or v_y > 590 or v_x < -70 or v_x > 1030 then
      exit;
    end if;
  end loop;

  v_streak := case when v_made then coalesce(v_last_streak,0) + 1 else 0 end;
  v_best := greatest(coalesce(v_last_best,0), v_streak);

  insert into private.basketball_shot_events(
    shot_id, run_id, match_id, user_id, shot_number, aim_x, launch_vy,
    accepted_at, elapsed_ms, made, streak_after, best_streak_after
  ) values (
    p_shot_id, p_run_id, p_match_id, v_uid, v_shot_number, p_aim_x, p_launch_vy,
    v_now, v_elapsed_ms, v_made, v_streak, v_best
  );

  select count(*)::integer, count(*) filter (where made)::integer,
         coalesce(max(best_streak_after),0)::integer
    into v_shots, v_score, v_best
  from private.basketball_shot_events
  where user_id = v_uid
    and ((p_run_id is not null and run_id = p_run_id)
      or (p_match_id is not null and match_id = p_match_id));
  v_misses := v_shots - v_score;

  return jsonb_build_object(
    'accepted',true,'duplicate',false,'made',v_made,
    'shot_number',v_shot_number,'shots',v_shots,'score',v_score,
    'misses',v_misses,'streak',v_streak,'best_streak',v_best,
    'elapsed_ms',v_elapsed_ms
  );
end;
$function$;

revoke all on function public.basketball_submit_shot(uuid,uuid,uuid,double precision,double precision) from public, anon;
grant execute on function public.basketball_submit_shot(uuid,uuid,uuid,double precision,double precision) to authenticated;

create or replace function public.basketball_get_game_clock(
  p_run_id uuid default null,
  p_match_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_server_now timestamptz := clock_timestamp();
  v_started_at timestamptz;
  v_duration integer;
  v_difficulty text;
  v_shots integer := 0;
  v_score integer := 0;
  v_streak integer := 0;
  v_best_streak integer := 0;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para sincronizar la partida.';
  end if;
  if (p_run_id is null) = (p_match_id is null) then
    raise exception 'Indica una única partida o duelo.';
  end if;

  if p_run_id is not null then
    select r.started_at, r.mode_seconds, r.difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_runs r
    where r.id = p_run_id and r.user_id = v_uid and r.completed_at is null;
    if not found then
      raise exception 'Partida no encontrada o ya finalizada.';
    end if;
  else
    select m.start_at, m.duration_seconds, m.difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_duel_matches m
    where m.id = p_match_id
      and v_uid in (m.player_one, m.player_two)
      and m.status = 'playing'
      and m.start_at is not null;
    if not found then
      raise exception 'Duelo no encontrado o todavía no iniciado.';
    end if;
  end if;

  select count(*)::integer,
         count(*) filter (where e.made)::integer,
         coalesce((array_agg(e.streak_after order by e.shot_number desc))[1],0)::integer,
         coalesce(max(e.best_streak_after),0)::integer
    into v_shots, v_score, v_streak, v_best_streak
  from private.basketball_shot_events e
  where e.user_id = v_uid
    and ((p_run_id is not null and e.run_id = p_run_id)
      or (p_match_id is not null and e.match_id = p_match_id));

  return jsonb_build_object(
    'server_now',v_server_now,'start_at',v_started_at,
    'duration',v_duration,'difficulty',v_difficulty,
    'shots',v_shots,'score',v_score,'misses',v_shots-v_score,
    'streak',v_streak,'best_streak',v_best_streak
  );
end;
$function$;

revoke all on function public.basketball_get_game_clock(uuid,uuid) from public, anon;
grant execute on function public.basketball_get_game_clock(uuid,uuid) to authenticated;

create or replace function public.basketball_finish_run(
  p_run_id uuid,
  p_player_name text,
  p_made integer,
  p_shots integer,
  p_best_streak integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_run public.basketball_runs%rowtype;
  v_target integer;
  v_bonus integer;
  v_precision_bonus integer := 0;
  v_streak_bonus integer := 0;
  v_award integer;
  v_clear boolean;
  v_next text;
  v_coins integer;
  v_elapsed numeric;
  v_max_shots integer;
  v_made integer := 0;
  v_shots integer := 0;
  v_best_streak integer := 0;
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v_run
  from public.basketball_runs
  where id=p_run_id and user_id=v_user
  for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then
    raise exception 'Esta partida ya se ha contabilizado.';
  end if;
  if clock_timestamp() < v_run.started_at + make_interval(secs => v_run.mode_seconds - 4) then
    raise exception 'La partida todavía no ha terminado.';
  end if;

  v_elapsed := least(
    v_run.mode_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_run.started_at)))
  );
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;

  select count(*)::integer, count(*) filter (where e.made)::integer,
         coalesce(max(e.best_streak_after),0)::integer
    into v_shots, v_made, v_best_streak
  from private.basketball_shot_events e
  where e.run_id=p_run_id and e.user_id=v_user;

  if v_shots > v_max_shots then
    raise exception 'Resultado no válido: frecuencia de lanzamientos incompatible con la duración.';
  end if;

  v_target := (case v_run.difficulty when 'easy' then 5 when 'medium' then 8 else 11 end) * (v_run.mode_seconds / 30);
  v_clear := v_made >= v_target;
  v_bonus := case when not v_clear then 0 when v_run.difficulty='easy' then 12 when v_run.difficulty='medium' then 24 else 40 end;
  v_precision_bonus := case when v_shots >= 5 and v_made::numeric / v_shots >= 0.60 then 10 else 0 end;
  v_streak_bonus := case when v_best_streak >= 6 then 20 when v_best_streak >= 4 then 10 else 0 end;
  v_award := v_made * 2 + v_bonus + v_precision_bonus + v_streak_bonus;
  v_next := case
    when v_clear and v_run.difficulty='easy' then 'medium'
    when v_clear and v_run.difficulty='medium' then 'hard'
    else v_run.difficulty end;

  update public.basketball_profiles
    set coins=coins+v_award,
        unlocked_difficulty=case
          when (case v_next when 'easy' then 1 when 'medium' then 2 else 3 end) >
               (case unlocked_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end)
          then v_next else unlocked_difficulty end,
        updated_at=now()
    where user_id=v_user returning coins into v_coins;

  insert into public.basketball_scores(user_id,player_name,mode_seconds,difficulty,score,shots,made,best_streak)
  values(v_user,left(coalesce(nullif(trim(p_player_name),''),'Jugador'),24),v_run.mode_seconds,v_run.difficulty,v_made,v_shots,v_made,v_best_streak);

  update public.basketball_runs set completed_at=now(),score=v_made,shots=v_shots,
    coins_awarded=v_award,stage_cleared=v_clear where id=p_run_id;

  return jsonb_build_object('score',v_made,'shots',v_shots,'target',v_target,'cleared',v_clear,
    'coins_awarded',v_award,'coins_total',v_coins,'unlocked_difficulty',v_next,
    'precision_bonus',v_precision_bonus,'streak_bonus',v_streak_bonus,'best_streak',v_best_streak);
end;
$function$;

create or replace function public.basketball_duel_submit_result(
  p_match_id uuid,
  p_score integer,
  p_shots integer,
  p_best_streak integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_count integer;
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
  v_elapsed numeric;
  v_max_shots integer;
  v_score integer := 0;
  v_shots integer := 0;
  v_best_streak integer := 0;
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  select * into v_m
  from public.basketball_duel_matches
  where id=p_match_id and v_uid in(player_one,player_two)
  for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status not in ('playing','completed') or v_m.start_at is null then
    raise exception 'El duelo todavía no ha comenzado.';
  end if;
  if clock_timestamp()<v_m.start_at+make_interval(secs=>v_m.duration_seconds-3) then
    raise exception 'El tiempo de juego todavía no ha terminado.';
  end if;

  v_elapsed := least(
    v_m.duration_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_m.start_at)))
  );
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;

  select count(*)::integer, count(*) filter (where e.made)::integer,
         coalesce(max(e.best_streak_after),0)::integer
    into v_shots, v_score, v_best_streak
  from private.basketball_shot_events e
  where e.match_id=p_match_id and e.user_id=v_uid;

  if v_shots > v_max_shots then
    raise exception 'Resultado no válido: frecuencia de lanzamientos incompatible con la duración.';
  end if;
  if exists(select 1 from public.basketball_duel_results where match_id=p_match_id and user_id=v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;

  insert into public.basketball_duel_results(match_id,user_id,score,shots,best_streak)
  values(p_match_id,v_uid,v_score,v_shots,v_best_streak);

  select count(*) into v_count from public.basketball_duel_results where match_id=p_match_id;
  if v_count=2 then
    select score into v_a from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_one;
    select score into v_b from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_two;
    v_winner:=case when v_a>v_b then v_m.player_one when v_b>v_a then v_m.player_two else null end;

    insert into public.basketball_duel_ratings(user_id)
    values(v_m.player_one),(v_m.player_two)
    on conflict(user_id) do nothing;
    perform 1 from public.basketball_duel_ratings
    where user_id in(v_m.player_one,v_m.player_two)
    order by user_id for update;

    select rating into v_rating_a from public.basketball_duel_ratings where user_id=v_m.player_one;
    select rating into v_rating_b from public.basketball_duel_ratings where user_id=v_m.player_two;
    v_actual:=case when v_a>v_b then 1 when v_a=v_b then 0.5 else 0 end;
    v_expected:=1/(1+power(10::numeric,(v_rating_b-v_rating_a)::numeric/400));
    v_delta_a:=round(32*(v_actual-v_expected))::integer;
    v_delta_b:=-v_delta_a;
    v_outcome_a:=case when v_a>v_b then 'win' when v_a<v_b then 'loss' else 'draw' end;
    v_outcome_b:=case when v_b>v_a then 'win' when v_b<v_a then 'loss' else 'draw' end;

    update public.basketball_duel_ratings
    set rating=greatest(100,rating+v_delta_a),
        peak_rating=greatest(peak_rating,rating+v_delta_a),
        games=games+1,
        wins=wins+(case when v_outcome_a='win' then 1 else 0 end),
        losses=losses+(case when v_outcome_a='loss' then 1 else 0 end),
        draws=draws+(case when v_outcome_a='draw' then 1 else 0 end),
        updated_at=now()
    where user_id=v_m.player_one;

    update public.basketball_duel_ratings
    set rating=greatest(100,rating+v_delta_b),
        peak_rating=greatest(peak_rating,rating+v_delta_b),
        games=games+1,
        wins=wins+(case when v_outcome_b='win' then 1 else 0 end),
        losses=losses+(case when v_outcome_b='loss' then 1 else 0 end),
        draws=draws+(case when v_outcome_b='draw' then 1 else 0 end),
        updated_at=now()
    where user_id=v_m.player_two;

    insert into public.basketball_duel_rating_history(
      match_id,user_id,rating_before,rating_after,rating_delta,opponent_rating_before,outcome
    )
    values
      (p_match_id,v_m.player_one,v_rating_a,greatest(100,v_rating_a+v_delta_a),greatest(100,v_rating_a+v_delta_a)-v_rating_a,v_rating_b,v_outcome_a),
      (p_match_id,v_m.player_two,v_rating_b,greatest(100,v_rating_b+v_delta_b),greatest(100,v_rating_b+v_delta_b)-v_rating_b,v_rating_a,v_outcome_b);

    update public.basketball_duel_matches set status='completed' where id=p_match_id;
    return jsonb_build_object(
      'submitted',true,'completed',true,'my_score',v_score,
      'player_one_score',v_a,'player_two_score',v_b,
      'winner_id',v_winner,'draw',v_winner is null,'rating_updated',true,
      'my_rating',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a) else greatest(100,v_rating_b+v_delta_b) end,
      'my_rating_delta',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a)-v_rating_a else greatest(100,v_rating_b+v_delta_b)-v_rating_b end
    );
  end if;
  return jsonb_build_object('submitted',true,'completed',false,'waiting_for_opponent',true,'my_score',v_score);
end;
$function$;

revoke all on function public.basketball_finish_run(uuid,text,integer,integer,integer) from public, anon;
grant execute on function public.basketball_finish_run(uuid,text,integer,integer,integer) to authenticated;
revoke all on function public.basketball_duel_submit_result(uuid,integer,integer,integer) from public, anon;
grant execute on function public.basketball_duel_submit_result(uuid,integer,integer,integer) to authenticated;
