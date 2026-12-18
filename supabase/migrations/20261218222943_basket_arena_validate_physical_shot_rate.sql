create or replace function public.basketball_finish_run(
  p_run_id uuid, p_player_name text, p_made integer, p_shots integer, p_best_streak integer
)
returns jsonb language plpgsql security definer set search_path to ''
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
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v_run from public.basketball_runs
  where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'Esta partida ya se ha contabilizado.'; end if;
  if clock_timestamp() < v_run.started_at + make_interval(secs => v_run.mode_seconds - 4) then
    raise exception 'La partida todavía no ha terminado.';
  end if;
  v_elapsed := least(v_run.mode_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_run.started_at))));
  -- El juego solo permite un balón activo; 1,30 s deja margen frente al ciclo mínimo aproximado de 1,39 s.
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;
  if p_made is null or p_shots is null or p_best_streak is null
     or p_made < 0 or p_shots < p_made or p_shots > v_max_shots
     or p_best_streak < 0 or p_best_streak > p_made then
    raise exception 'Resultado no válido: número de tiros o canastas incompatible con la duración.';
  end if;
  v_target := (case v_run.difficulty when 'easy' then 5 when 'medium' then 8 else 11 end) * (v_run.mode_seconds / 30);
  v_clear := p_made >= v_target;
  v_bonus := case when not v_clear then 0 when v_run.difficulty='easy' then 12 when v_run.difficulty='medium' then 24 else 40 end;
  v_precision_bonus := case when p_shots >= 5 and p_made::numeric / p_shots >= 0.60 then 10 else 0 end;
  v_streak_bonus := case when p_best_streak >= 6 then 20 when p_best_streak >= 4 then 10 else 0 end;
  v_award := p_made * 2 + v_bonus + v_precision_bonus + v_streak_bonus;
  v_next := case when v_clear and v_run.difficulty='easy' then 'medium'
    when v_clear and v_run.difficulty='medium' then 'hard' else v_run.difficulty end;
  update public.basketball_profiles set coins=coins+v_award,
    unlocked_difficulty=case
      when (case v_next when 'easy' then 1 when 'medium' then 2 else 3 end) >
           (case unlocked_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end)
      then v_next else unlocked_difficulty end,
    updated_at=now()
  where user_id=v_user returning coins into v_coins;
  insert into public.basketball_scores(user_id,player_name,mode_seconds,difficulty,score,shots,made,best_streak)
  values(v_user,left(coalesce(nullif(trim(p_player_name),''),'Jugador'),24),v_run.mode_seconds,
    v_run.difficulty,p_made,p_shots,p_made,p_best_streak);
  update public.basketball_runs set completed_at=now(),score=p_made,shots=p_shots,
    coins_awarded=v_award,stage_cleared=v_clear where id=p_run_id;
  return jsonb_build_object('score',p_made,'target',v_target,'cleared',v_clear,
    'coins_awarded',v_award,'coins_total',v_coins,'unlocked_difficulty',v_next,
    'precision_bonus',v_precision_bonus,'streak_bonus',v_streak_bonus,'best_streak',p_best_streak);
end;
$function$;

create or replace function public.basketball_duel_submit_result(
  p_match_id uuid, p_score integer, p_shots integer, p_best_streak integer
)
returns jsonb language plpgsql security definer set search_path to ''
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
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  select * into v_m from public.basketball_duel_matches
  where id=p_match_id and v_uid in(player_one,player_two) for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if p_score is null or p_shots is null or p_best_streak is null
     or p_score<0 or p_shots<p_score or p_best_streak<0 or p_best_streak>p_score then
    raise exception 'Resultado no válido.';
  end if;
  if v_m.status not in ('playing','completed') or v_m.start_at is null then
    raise exception 'El duelo todavía no ha comenzado.';
  end if;
  if clock_timestamp()<v_m.start_at+make_interval(secs=>v_m.duration_seconds-3) then
    raise exception 'El tiempo de juego todavía no ha terminado.';
  end if;
  v_elapsed := least(v_m.duration_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_m.start_at))));
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;
  if p_shots > v_max_shots then
    raise exception 'Resultado no válido: número de tiros incompatible con la duración del duelo.';
  end if;
  if exists(select 1 from public.basketball_duel_results where match_id=p_match_id and user_id=v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;
  insert into public.basketball_duel_results(match_id,user_id,score,shots,best_streak)
  values(p_match_id,v_uid,p_score,p_shots,p_best_streak);
  select count(*) into v_count from public.basketball_duel_results where match_id=p_match_id;
  if v_count=2 then
    select score into v_a from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_one;
    select score into v_b from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_two;
    v_winner:=case when v_a>v_b then v_m.player_one when v_b>v_a then v_m.player_two else null end;
    insert into public.basketball_duel_ratings(user_id) values(v_m.player_one),(v_m.player_two)
    on conflict(user_id) do nothing;
    perform 1 from public.basketball_duel_ratings
    where user_id in(v_m.player_one,v_m.player_two) order by user_id for update;
    select rating into v_rating_a from public.basketball_duel_ratings where user_id=v_m.player_one;
    select rating into v_rating_b from public.basketball_duel_ratings where user_id=v_m.player_two;
    v_actual:=case when v_a>v_b then 1 when v_a=v_b then 0.5 else 0 end;
    v_expected:=1/(1+power(10::numeric,(v_rating_b-v_rating_a)::numeric/400));
    v_delta_a:=round(32*(v_actual-v_expected))::integer;
    v_delta_b:=-v_delta_a;
    v_outcome_a:=case when v_a>v_b then 'win' when v_a<v_b then 'loss' else 'draw' end;
    v_outcome_b:=case when v_b>v_a then 'win' when v_b<v_a then 'loss' else 'draw' end;
    update public.basketball_duel_ratings set rating=greatest(100,rating+v_delta_a),
      peak_rating=greatest(peak_rating,rating+v_delta_a),games=games+1,
      wins=wins+(case when v_outcome_a='win' then 1 else 0 end),
      losses=losses+(case when v_outcome_a='loss' then 1 else 0 end),
      draws=draws+(case when v_outcome_a='draw' then 1 else 0 end),updated_at=now()
    where user_id=v_m.player_one;
    update public.basketball_duel_ratings set rating=greatest(100,rating+v_delta_b),
      peak_rating=greatest(peak_rating,rating+v_delta_b),games=games+1,
      wins=wins+(case when v_outcome_b='win' then 1 else 0 end),
      losses=losses+(case when v_outcome_b='loss' then 1 else 0 end),
      draws=draws+(case when v_outcome_b='draw' then 1 else 0 end),updated_at=now()
    where user_id=v_m.player_two;
    insert into public.basketball_duel_rating_history(
      match_id,user_id,rating_before,rating_after,rating_delta,opponent_rating_before,outcome
    ) values
      (p_match_id,v_m.player_one,v_rating_a,greatest(100,v_rating_a+v_delta_a),greatest(100,v_rating_a+v_delta_a)-v_rating_a,v_rating_b,v_outcome_a),
      (p_match_id,v_m.player_two,v_rating_b,greatest(100,v_rating_b+v_delta_b),greatest(100,v_rating_b+v_delta_b)-v_rating_b,v_rating_a,v_outcome_b);
    update public.basketball_duel_matches set status='completed' where id=p_match_id;
    return jsonb_build_object('submitted',true,'completed',true,'my_score',p_score,
      'player_one_score',v_a,'player_two_score',v_b,'winner_id',v_winner,'draw',v_winner is null,
      'rating_updated',true,
      'my_rating',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a) else greatest(100,v_rating_b+v_delta_b) end,
      'my_rating_delta',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a)-v_rating_a else greatest(100,v_rating_b+v_delta_b)-v_rating_b end);
  end if;
  return jsonb_build_object('submitted',true,'completed',false,'waiting_for_opponent',true,'my_score',p_score);
end;
$function$;
