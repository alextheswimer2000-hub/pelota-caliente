-- Basket Arena: correcciones críticas (clasificación 90s, tiros con latencia,
-- ligas semanal/mensual separadas por dificultad). Solo objetos basket*.
-- 1) Clasificación: la RPC filtraba p_mode_seconds in (30,60) y la pestaña
--    de 90 SEG siempre salía vacía aunque existieran marcas de 90s.
-- 2) Tiros: ventana de confirmación 6s -> 15s (cola serial + reintentos +
--    latencia), registro/confirmación idempotentes ante timeouts ambiguos,
--    hueco de secuencia sin cascada de rechazos y ritmo entre registros
--    1,0s -> 0,85s para absorber jitter de red. Se mantienen el tope por
--    tiempo desde el inicio ((seq-1)*1,0s), la caducidad modo+15s y el
--    máximo de tiros al cerrar la partida.
-- 3) Ligas por dificultad: semanal y mensual (divisiones, ascensos,
--    campeón anterior, reclamos e historial) se calculan solo con marcas
--    de 60s de la dificultad pedida; antes fácil/medio/difícil competían
--    mezclados y la marca en fácil dominaba siempre.
begin;

CREATE OR REPLACE FUNCTION public.basketball_leaderboard_progress(p_difficulty text, p_mode_seconds integer)
 RETURNS TABLE(player_name text, score integer, created_at timestamp with time zone, level integer, badge_count integer, badges jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with best as (
    select distinct on (s.user_id)
      s.user_id,s.player_name,s.score,s.created_at
    from public.basketball_scores s
    where s.difficulty=p_difficulty and s.mode_seconds=p_mode_seconds
      and p_difficulty in ('easy','medium','hard') and p_mode_seconds in (30,60,90)
    order by s.user_id,s.score desc,s.created_at asc
  )
  select b.player_name,b.score,b.created_at,
    greatest(1,floor((1+sqrt(1+8.0*coalesce(p.xp,0)/100))/2)::integer),
    coalesce(bc.badge_count,0)::integer,
    coalesce(bj.badges,'[]'::jsonb)
  from best b
  left join public.basketball_player_progress p on p.user_id=b.user_id
  left join lateral (select count(*) as badge_count from public.basketball_player_badges x where x.user_id=b.user_id) bc on true
  left join lateral (
    select jsonb_agg(x.badge_id order by x.earned_at desc) as badges
    from (select badge_id,earned_at from public.basketball_player_badges where user_id=b.user_id order by earned_at desc limit 3) x
  ) bj on true
  order by b.score desc,b.created_at asc
  limit 10;
$function$
;

CREATE OR REPLACE FUNCTION public.basketball_register_shot(p_run_id uuid, p_seq integer, p_made boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid := auth.uid(); v_run public.basketball_runs%rowtype;
  v_max integer; v_last timestamptz; v_existing public.basketball_shots%rowtype;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar.'; end if;
  if p_seq is null or p_seq <= 0 or p_seq > 200 then raise exception 'Secuencia de tiro no válida.'; end if;
  select * into v_run from public.basketball_runs where id = p_run_id and user_id = v_user for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'La partida ya ha terminado.'; end if;
  if now() > v_run.started_at + make_interval(secs => v_run.mode_seconds + 15) then
    raise exception 'La partida ha caducado.'; end if;
  select coalesce(max(seq),0), max(registered_at) into v_max, v_last
    from public.basketball_shots where run_id = p_run_id;
  select * into v_existing from public.basketball_shots where run_id = p_run_id and seq = p_seq;
  if found then
    -- Confirmación de canasta: solo sobre un tiro ya registrado, una vez y a tiempo.
    if not p_made then return; end if; -- reintento idempotente tras timeout ambiguo
    if v_existing.made then return; end if; -- confirmación idempotente
    if now() - v_existing.registered_at > interval '15 seconds' then
      raise exception 'Confirmación de canasta fuera de tiempo.'; end if;
    update public.basketball_shots set made = true, confirmed_at = now()
     where run_id = p_run_id and seq = p_seq;
    return;
  end if;
  -- Tiro nuevo: secuencia consecutiva obligatoria y ritmo mínimo siempre.
  if p_made then raise exception 'No se puede confirmar una canasta sin registrar el tiro.'; end if;
  -- Sin cascada por un tiro perdido: se admite hueco de secuencia si el ritmo
  -- desde el inicio y entre registros sigue acotando el total (antitrampas).
  if v_last is not null and now() - v_last < interval '0.85 seconds' then
    raise exception 'Ritmo de tiros no válido.'; end if;
  if now() - v_run.started_at < make_interval(secs => (p_seq - 1) * 1.0) then
    raise exception 'Ritmo de tiros no válido.'; end if;
  insert into public.basketball_shots(run_id, seq, made) values (p_run_id, p_seq, false);
end; $function$
;

CREATE OR REPLACE FUNCTION public.basketball_duel_register_shot(p_match_id uuid, p_seq integer, p_made boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_max integer;
  v_last timestamptz;
  v_existing public.basketball_duel_shots%rowtype;
begin
  if v_uid is null then raise exception 'Inicia sesión para jugar.'; end if;
  if p_seq is null or p_seq <= 0 or p_seq > 200 then raise exception 'Secuencia de tiro no válida.'; end if;
  select * into v_m from public.basketball_duel_matches
  where id = p_match_id and v_uid in (player_one, player_two) for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status <> 'playing' or v_m.start_at is null then
    raise exception 'El duelo no está en juego.';
  end if;
  if now() < v_m.start_at then raise exception 'El duelo todavía no ha comenzado.'; end if;
  if now() > v_m.start_at + make_interval(secs => v_m.duration_seconds + 15) then
    raise exception 'El duelo ha caducado.';
  end if;
  if exists (select 1 from public.basketball_duel_results
             where match_id = p_match_id and user_id = v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;
  select coalesce(max(seq), 0), max(registered_at) into v_max, v_last
    from public.basketball_duel_shots where match_id = p_match_id and user_id = v_uid;
  select * into v_existing from public.basketball_duel_shots
   where match_id = p_match_id and user_id = v_uid and seq = p_seq;
  if found then
    -- Confirmación de canasta: solo sobre un tiro ya registrado, una vez y a tiempo.
    if not p_made then return; end if; -- reintento idempotente tras timeout ambiguo
    if v_existing.made then return; end if; -- confirmación idempotente
    if now() - v_existing.registered_at > interval '15 seconds' then
      raise exception 'Confirmación de canasta fuera de tiempo.';
    end if;
    update public.basketball_duel_shots set made = true, confirmed_at = now()
     where match_id = p_match_id and user_id = v_uid and seq = p_seq;
    return;
  end if;
  -- Tiro nuevo: secuencia consecutiva obligatoria y ritmo mínimo siempre.
  if p_made then raise exception 'No se puede confirmar una canasta sin registrar el tiro.'; end if;
  -- Sin cascada por un tiro perdido: se admite hueco de secuencia si el ritmo
  -- desde el inicio y entre registros sigue acotando el total (antitrampas).
  if v_last is not null and now() - v_last < interval '0.85 seconds' then
    raise exception 'Ritmo de tiros no válido.';
  end if;
  if now() - v_m.start_at < make_interval(secs => (p_seq - 1) * 1.0) then
    raise exception 'Ritmo de tiros no válido.';
  end if;
  insert into public.basketball_duel_shots(match_id, user_id, seq, made)
  values (p_match_id, v_uid, p_seq, false);
end;
$function$
;


alter table public.basketball_monthly_leagues
  add column if not exists difficulty text not null default 'easy'
  check (difficulty in ('easy','medium','hard'));
alter table public.basketball_monthly_leagues drop constraint if exists basketball_monthly_leagues_pkey;
alter table public.basketball_monthly_leagues add primary key (user_id, season_start, difficulty);

alter table public.basketball_monthly_claims
  add column if not exists difficulty text not null default 'easy'
  check (difficulty in ('easy','medium','hard'));
alter table public.basketball_monthly_claims drop constraint if exists basketball_monthly_claims_pkey;
alter table public.basketball_monthly_claims add primary key (user_id, season_start, difficulty);

alter table public.basketball_weekly_claims
  add column if not exists difficulty text not null default 'easy'
  check (difficulty in ('easy','medium','hard'));
alter table public.basketball_weekly_claims drop constraint if exists basketball_weekly_claims_user_id_week_start_key;
alter table public.basketball_weekly_claims
  add constraint basketball_weekly_claims_user_week_difficulty_key unique (user_id, week_start, difficulty);

create index if not exists basketball_scores_league_idx
  on public.basketball_scores (mode_seconds, difficulty, created_at, user_id);

-- Firmas nuevas con p_difficulty (default 'easy' para clientes antiguos):
-- hay que soltar las firmas sin argumentos para evitar ambigüedad.
drop function if exists public.basketball_weekly_event_status();
drop function if exists public.basketball_claim_weekly_reward();
drop function if exists public.basketball_monthly_league_status();
drop function if exists public.basketball_claim_monthly_reward();
drop function if exists public.basketball_monthly_career();

CREATE OR REPLACE FUNCTION public.basketball_weekly_event_status(p_difficulty text default 'easy')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_week date;
  v_prev date;
  v_rows jsonb := '[]'::jsonb;
  v_rank integer;
  v_prev_rank integer;
  v_prev_winner uuid;
  v_prev_winner_name text;
  v_prev_winner_score integer;
  v_prev_claimed boolean := false;
begin
  if v_user is null then raise exception 'Inicia sesión para participar en el evento semanal.'; end if;
 if p_difficulty is null or p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
  v_week := v_today - (extract(isodow from v_today)::integer - 1);
  v_prev := v_week - 7;

  with best as (
    select s.user_id,
      coalesce(max(nullif(s.player_name,'')), 'Jugador') as player_name,
      max(s.score)::integer as score,
      min(s.created_at) filter (where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty and s2.created_at >= v_week::timestamp at time zone 'Europe/Madrid' and s2.created_at < (v_week+7)::timestamp at time zone 'Europe/Madrid')) as achieved_at
    from public.basketball_scores s
    where s.mode_seconds=60 and s.difficulty=p_difficulty
      and s.created_at >= v_week::timestamp at time zone 'Europe/Madrid'
      and s.created_at < (v_week+7)::timestamp at time zone 'Europe/Madrid'
    group by s.user_id
  ), ranked as (
    select *, row_number() over(order by score desc, achieved_at asc, user_id) as pos from best
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank',pos,'player_name',player_name,'score',score,'user_id',user_id) order by pos) filter(where pos<=10),'[]'::jsonb),
         max(pos) filter(where user_id=v_user)
  into v_rows,v_rank from ranked;

  with best as (
    select s.user_id, coalesce(max(nullif(s.player_name,'')),'Jugador') as player_name,
      max(s.score)::integer as score,
      min(s.created_at) filter (where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty and s2.created_at >= v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at < v_week::timestamp at time zone 'Europe/Madrid')) as achieved_at
    from public.basketball_scores s
    where s.mode_seconds=60 and s.difficulty=p_difficulty
      and s.created_at >= v_prev::timestamp at time zone 'Europe/Madrid'
      and s.created_at < v_week::timestamp at time zone 'Europe/Madrid'
    group by s.user_id
  )
  select user_id,player_name,score into v_prev_winner,v_prev_winner_name,v_prev_winner_score
  from best order by score desc,achieved_at asc,user_id limit 1;

  with prev_ranked as (
    select s.user_id,max(s.score)::integer score,
      min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) achieved_at
    from public.basketball_scores s where s.mode_seconds=60 and s.difficulty=p_difficulty and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid'
    group by s.user_id
  ), ranked_prev as (select user_id,row_number() over(order by score desc,achieved_at asc nulls last,user_id) pos from prev_ranked)
  select pos into v_prev_rank from ranked_prev where user_id=v_user;

  select exists(select 1 from public.basketball_weekly_claims where user_id=v_user and week_start=v_prev and difficulty=p_difficulty)
  into v_prev_claimed;

  return jsonb_build_object(
    'difficulty',p_difficulty,'week_start',v_week,'week_end',v_week+6,'leaderboard',private.basketball_enrich_rank_rows(v_rows),'my_rank',v_rank,
    'previous_week_start',v_prev,'previous_winner',v_prev_winner_name,
    'previous_winner_score',v_prev_winner_score,
    'can_claim_previous',v_prev_rank is not null and not v_prev_claimed,
    'previous_rank',v_prev_rank,
    'previous_reward_coins',case when v_prev_rank=1 then 100 when v_prev_rank=2 then 60 when v_prev_rank=3 then 40 else 10 end,
    'previous_claimed',v_prev_claimed
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.basketball_claim_weekly_reward(p_difficulty text default 'easy')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_week date;
 v_prev date;
 v_rank integer;
 v_score integer;
 v_coins_award integer;
 v_ball text;
 v_total integer;
 v_community_points integer:=5;
 v_wallet public.user_point_wallets%rowtype;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar recompensas.'; end if;
 if p_difficulty is null or p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
 v_week:=(now() at time zone 'Europe/Madrid')::date-(extract(isodow from (now() at time zone 'Europe/Madrid')::date)::integer-1);
 v_prev:=v_week-7;
 with best as (
  select s.user_id,max(s.score)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_scores s where s.mode_seconds=60 and s.difficulty=p_difficulty and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid' group by s.user_id
 ), ranked as (select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from best)
 select pos,score into v_rank,v_score from ranked where user_id=v_user;
 if v_rank is null then raise exception 'Necesitas una marca en la semana anterior para reclamar.'; end if;
 v_coins_award:=case when v_rank=1 then 100 when v_rank=2 then 60 when v_rank=3 then 40 else 10 end;
 v_ball:=case when v_rank=1 then 'weeklychamp' else null end;
 insert into public.basketball_weekly_claims(user_id,week_start,difficulty,reward)
 values(v_user,v_prev,p_difficulty,case v_rank when 1 then 'weekly_first' when 2 then 'weekly_second' when 3 then 'weekly_third' else 'weekly_participation' end)
 on conflict(user_id,week_start,difficulty) do nothing;
 if not found then raise exception 'Ya has reclamado la recompensa de esta semana.'; end if;
 update public.basketball_profiles set
  owned_balls=case when v_ball is not null and not(v_ball=any(owned_balls)) then array_append(owned_balls,v_ball) else owned_balls end,
  coins=coins+v_coins_award,updated_at=now()
 where user_id=v_user returning coins into v_total;
 if not found then raise exception 'No se encontró tu perfil de jugador.'; end if;
 insert into public.user_point_wallets(user_id,daily_date) values(v_user,(now() at time zone 'Europe/Madrid')::date)
 on conflict(user_id) do nothing;
 update public.user_point_wallets set points=points+v_community_points,
  daily_date=(now() at time zone 'Europe/Madrid')::date,
  daily_points=case when daily_date<>(now() at time zone 'Europe/Madrid')::date then 0 else daily_points end,
  updated_at=now() where user_id=v_user returning * into v_wallet;
 insert into public.user_point_earnings(user_id,points,source,earned_at)
 values(v_user,v_community_points,'basketball_weekly_reward',now());
 return jsonb_build_object('difficulty',p_difficulty,'rank',v_rank,'score',v_score,'coins_awarded',v_coins_award,'coins_total',v_total,
  'reward',v_ball,'week_start',v_prev,'community_points_awarded',v_community_points,'community_points_total',v_wallet.points);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.basketball_monthly_league_status(p_difficulty text default 'easy')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_month date:=(now() at time zone 'Europe/Madrid')::date;
 v_start date;
 v_prev date;
 v_division text;
 v_prev_division text;
 v_prev_rank integer;
 v_prev_size integer;
 v_rank integer;
 v_size integer;
 v_score integer;
 v_rows jsonb:='[]'::jsonb;
 v_prev_winner text;
 v_prev_winner_score integer;
 v_prev_winner_user uuid;
 v_claimed boolean:=false;
begin
 if v_user is null then raise exception 'Inicia sesión para participar en la liga mensual.'; end if;
 if p_difficulty is null or p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
 v_start:=date_trunc('month',v_month)::date;
 v_prev:=(v_start-interval '1 month')::date;
 select division into v_division from public.basketball_monthly_leagues
  where user_id=v_user and season_start=v_start and difficulty=p_difficulty;
 if v_division is null then
  with prev as (
   select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
    min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
      where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty
      and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
      and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
   from public.basketball_monthly_leagues m
   left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
    and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
   where m.season_start=v_prev and m.difficulty=p_difficulty group by m.user_id,m.division
  ), ranked as (
   select *,row_number() over(partition by division order by score desc,achieved asc nulls last,user_id) pos,
    count(*) over(partition by division) n from prev
  )
  select division,pos,n into v_prev_division,v_prev_rank,v_prev_size from ranked where user_id=v_user;
  v_division:=case
   when v_prev_division is null then 'bronze'
   when v_prev_size>=6 and v_prev_rank<=3 and v_prev_division='bronze' then 'silver'
   when v_prev_size>=6 and v_prev_rank<=3 and v_prev_division='silver' then 'gold'
   when v_prev_size>=6 and v_prev_rank<=3 and v_prev_division='gold' then 'elite'
   when v_prev_size>=6 and v_prev_rank>v_prev_size-3 and v_prev_division='elite' then 'gold'
   when v_prev_size>=6 and v_prev_rank>v_prev_size-3 and v_prev_division='gold' then 'silver'
   when v_prev_size>=6 and v_prev_rank>v_prev_size-3 and v_prev_division='silver' then 'bronze'
   else v_prev_division end;
  insert into public.basketball_monthly_leagues(user_id,season_start,difficulty,division)
   values(v_user,v_start,p_difficulty,v_division) on conflict(user_id,season_start,difficulty) do nothing;
  select division into v_division from public.basketball_monthly_leagues where user_id=v_user and season_start=v_start and difficulty=p_difficulty;
 end if;

 with cur as (
  select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
    where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty
    and s2.created_at>=v_start::timestamp at time zone 'Europe/Madrid'
    and s2.created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid')) achieved,
   coalesce(max(nullif(s.player_name,'')),'Jugador') player_name
  from public.basketball_monthly_leagues m
  left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
   and s.created_at>=v_start::timestamp at time zone 'Europe/Madrid'
   and s.created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_start and m.difficulty=p_difficulty and m.division=v_division group by m.user_id,m.division
 ), ranked as (
  select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos,count(*) over() n from cur
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',pos,'player_name',player_name,'score',score,'user_id',user_id) order by pos) filter(where pos<=10),'[]'::jsonb),
  max(pos) filter(where user_id=v_user),max(n),max(score) filter(where user_id=v_user)
 into v_rows,v_rank,v_size,v_score from ranked;

 -- Previous-season champion is the winner of the user's previous division.
 with prev as (
  select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
    where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty
    and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m
  left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
   and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
   and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_prev and m.difficulty=p_difficulty group by m.user_id,m.division
 ), ranked_prev as (
  select *,row_number() over(partition by division order by score desc,achieved asc nulls last,user_id) pos,
   count(*) over(partition by division) n from prev
 )
 select division,pos,n into v_prev_division,v_prev_rank,v_prev_size
 from ranked_prev where user_id=v_user;
 if v_prev_division is not null then
  with prev as (
   select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
    min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
     where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty
     and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
     and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved,
    coalesce(max(nullif(s.player_name,'')),'Jugador') player_name
   from public.basketball_monthly_leagues m
   left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
    and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
   where m.season_start=v_prev and m.difficulty=p_difficulty and m.division=v_prev_division
   group by m.user_id,m.division
  ), ranked as (
   select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from prev
  )
  select user_id,player_name,score into v_prev_winner_user,v_prev_winner,v_prev_winner_score
   from ranked where pos=1;
 end if;
 select exists(select 1 from public.basketball_monthly_claims where user_id=v_user and season_start=v_prev and difficulty=p_difficulty) into v_claimed;

 return jsonb_build_object(
  'difficulty',p_difficulty,'season_start',v_start,'season_end',(v_start+interval '1 month - 1 day')::date,
  'division',v_division,
  'division_label',case v_division when 'bronze' then 'Bronce' when 'silver' then 'Plata' when 'gold' then 'Oro' else 'Élite' end,
  'my_rank',v_rank,'division_size',coalesce(v_size,0),'my_score',coalesce(v_score,0),
  'leaderboard',private.basketball_enrich_rank_rows(v_rows),'previous_division',v_prev_division,'previous_rank',v_prev_rank,
  'promotion',case when v_prev_division is null then 'new'
   when (case v_division when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end)>
        (case v_prev_division when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end) then 'promoted'
   when v_division<>v_prev_division then 'relegated' else 'stay' end,
  'previous_champion',v_prev_winner,'previous_champion_score',v_prev_winner_score,
  'can_claim_previous',v_prev_rank is not null and not v_claimed,
  'previous_reward_coins',case when v_prev_rank=1 then 150 when v_prev_rank=2 then 100 when v_prev_rank=3 then 60 else 25 end,
  'previous_claimed',v_claimed
 );
end; $function$
;

CREATE OR REPLACE FUNCTION public.basketball_claim_monthly_reward(p_difficulty text default 'easy')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_start date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_prev date;
 v_division text;
 v_rank integer;
 v_score integer;
 v_coins_award integer;
 v_ball text;
 v_total integer;
 v_community_points integer:=10;
 v_wallet public.user_point_wallets%rowtype;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar recompensas.'; end if;
 if p_difficulty is null or p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
 v_prev:=(v_start-interval '1 month')::date;
 select division into v_division from public.basketball_monthly_leagues where user_id=v_user and season_start=v_prev and difficulty=p_difficulty;
 if v_division is null then raise exception 'No participaste en la temporada anterior.'; end if;
 with best as (
  select m.user_id,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_prev and m.difficulty=p_difficulty and m.division=v_division group by m.user_id
 ), ranked as (select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from best)
 select pos,score into v_rank,v_score from ranked where user_id=v_user;
 if v_rank is null then raise exception 'Necesitas una marca en la temporada anterior.'; end if;
 v_coins_award:=case when v_rank=1 then 150 when v_rank=2 then 100 when v_rank=3 then 60 else 25 end;
 v_ball:=case when v_rank=1 then 'monthlychamp' else null end;
 insert into public.basketball_monthly_claims(user_id,season_start,difficulty,reward)
 values(v_user,v_prev,p_difficulty,case v_rank when 1 then 'monthly_first' when 2 then 'monthly_second' when 3 then 'monthly_third' else 'monthly_participation' end)
 on conflict(user_id,season_start,difficulty) do nothing;
 if not found then raise exception 'Ya has reclamado la recompensa mensual.'; end if;
 update public.basketball_profiles set
  owned_balls=case when v_ball is not null and not(v_ball=any(owned_balls)) then array_append(owned_balls,v_ball) else owned_balls end,
  coins=coins+v_coins_award,updated_at=now()
 where user_id=v_user returning coins into v_total;
 if not found then raise exception 'No se encontró tu perfil de jugador.'; end if;
 insert into public.user_point_wallets(user_id,daily_date) values(v_user,(now() at time zone 'Europe/Madrid')::date)
 on conflict(user_id) do nothing;
 update public.user_point_wallets set points=points+v_community_points,
  daily_date=(now() at time zone 'Europe/Madrid')::date,
  daily_points=case when daily_date<>(now() at time zone 'Europe/Madrid')::date then 0 else daily_points end,
  updated_at=now() where user_id=v_user returning * into v_wallet;
 insert into public.user_point_earnings(user_id,points,source,earned_at)
 values(v_user,v_community_points,'basketball_monthly_reward',now());
 return jsonb_build_object('difficulty',p_difficulty,'rank',v_rank,'division',v_division,'score',v_score,'coins_awarded',v_coins_award,
  'coins_total',v_total,'reward',v_ball,'season_start',v_prev,
  'community_points_awarded',v_community_points,'community_points_total',v_wallet.points);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.basketball_monthly_career(p_difficulty text default 'easy')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_month date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_history jsonb:='[]'::jsonb;
 v_seasons integer:=0;
 v_champions integer:=0;
 v_promotions integer:=0;
 v_best integer:=1;
 v_podiums integer:=0;
begin
 if v_user is null then raise exception 'Inicia sesión para consultar tu trayectoria.'; end if;
 if p_difficulty is null or p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
 with user_seasons as (
  select season_start from public.basketball_monthly_leagues
  where user_id=v_user and difficulty=p_difficulty and season_start<v_month
 ), base as (
  select m.user_id,m.season_start,m.division,
   coalesce((select max(s.score) from public.basketball_scores s
    where s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
     and s.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
     and s.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'),0)::integer score,
   (select min(s.created_at) from public.basketball_scores s
    where s.user_id=m.user_id and s.mode_seconds=60 and s.difficulty=p_difficulty
     and s.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
     and s.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
     and s.score=(select max(s2.score) from public.basketball_scores s2
      where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.difficulty=p_difficulty
       and s2.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
       and s2.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m
  where m.difficulty=p_difficulty and m.season_start in (select season_start from user_seasons)
 ), ranked as (
  select b.*,row_number() over(partition by b.season_start,b.division order by b.score desc,b.achieved asc nulls last,b.user_id) as position,
   count(*) over(partition by b.season_start,b.division) as division_size
  from base b
 ), mine as (
  select * from ranked where user_id=v_user
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'season_start',r.season_start,
   'division',r.division,
   'division_label',case r.division when 'bronze' then 'Bronce' when 'silver' then 'Plata' when 'gold' then 'Oro' else 'Élite' end,
   'rank',r.position,'division_size',r.division_size,'score',r.score,
   'champion',r.position=1 and r.score>0,
   'medal',case when r.position=1 and r.score>0 then '🥇' when r.position=2 and r.score>0 then '🥈' when r.position=3 and r.score>0 then '🥉' else null end,
   'movement',case when r.division_size>=6 and r.position<=3 and r.division<>'elite' then 'promoted'
    when r.division_size>=6 and r.position>r.division_size-3 and r.division<>'bronze' then 'relegated' else 'stay' end
  ) order by r.season_start desc),'[]'::jsonb),
  count(*)::integer,
  count(*) filter(where r.position=1 and r.score>0)::integer,
  count(*) filter(where r.division_size>=6 and r.position<=3 and r.division<>'elite')::integer,
  coalesce(max(case r.division when 'elite' then 4 when 'gold' then 3 when 'silver' then 2 else 1 end),1),
  count(*) filter(where r.position<=3 and r.score>0)::integer
 into v_history,v_seasons,v_champions,v_promotions,v_best,v_podiums
 from mine r;
 return jsonb_build_object('difficulty',p_difficulty,'seasons_played',v_seasons,'championships',v_champions,
  'promotions',v_promotions,'podiums',v_podiums,
  'best_division',case v_best when 4 then 'elite' when 3 then 'gold' when 2 then 'silver' else 'bronze' end,
  'history',v_history);
end; $function$
;


revoke all on function public.basketball_weekly_event_status(text) from public, anon;
revoke all on function public.basketball_claim_weekly_reward(text) from public, anon;
revoke all on function public.basketball_monthly_league_status(text) from public, anon;
revoke all on function public.basketball_claim_monthly_reward(text) from public, anon;
revoke all on function public.basketball_monthly_career(text) from public, anon;
grant execute on function public.basketball_weekly_event_status(text) to authenticated, service_role;
grant execute on function public.basketball_claim_weekly_reward(text) to authenticated, service_role;
grant execute on function public.basketball_monthly_league_status(text) to authenticated, service_role;
grant execute on function public.basketball_claim_monthly_reward(text) to authenticated, service_role;
grant execute on function public.basketball_monthly_career(text) to authenticated, service_role;
commit;
