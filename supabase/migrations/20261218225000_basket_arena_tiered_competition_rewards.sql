alter table public.basketball_weekly_claims
  add column if not exists reward text not null default 'weeklychamp';

-- Weekly status: make every player with a previous-week score eligible to claim
-- and expose their exact position and coin reward.
do $block$
declare d text;
begin
 d:=pg_get_functiondef('public.basketball_weekly_event_status()'::regprocedure);
 d:=replace(d,'  v_rank integer;','  v_rank integer;'||chr(10)||'  v_prev_rank integer;');
 d:=replace(d,chr(92)||'n',chr(10));
 d:=replace(d,
 $old$  select exists(select 1 from public.basketball_weekly_claims where user_id=v_user and week_start=v_prev)$old$,
 $new$  with prev_ranked as (
    select s.user_id,max(s.score)::integer score,
      min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) achieved_at
    from public.basketball_scores s where s.mode_seconds=60 and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid'
    group by s.user_id
  ), ranked_prev as (select user_id,row_number() over(order by score desc,achieved_at asc nulls last,user_id) pos from prev_ranked)
  select pos into v_prev_rank from ranked_prev where user_id=v_user;
  select exists(select 1 from public.basketball_weekly_claims where user_id=v_user and week_start=v_prev)$new$);
 d:=replace(d,'''can_claim_previous'',v_prev_winner=v_user and not v_prev_claimed',
 '''can_claim_previous'',v_prev_rank is not null and not v_prev_claimed,
 '||'''previous_rank'',v_prev_rank,'||
 '''previous_reward_coins'',case when v_prev_rank=1 then 100 when v_prev_rank=2 then 60 when v_prev_rank=3 then 40 else 10 end');
 execute d;

 d:=pg_get_functiondef('public.basketball_monthly_league_status()'::regprocedure);
 d:=replace(d,'''can_claim_previous'',v_prev_winner_user=v_user and not v_claimed',
 '''can_claim_previous'',v_prev_rank is not null and not v_claimed,
 '||'''previous_reward_coins'',case when v_prev_rank=1 then 150 when v_prev_rank=2 then 100 when v_prev_rank=3 then 60 else 25 end');
 execute d;
end $block$;

create or replace function public.basketball_claim_weekly_reward()
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
 v_user uuid:=auth.uid(); v_week date; v_prev date; v_rank integer; v_score integer;
 v_coins_award integer; v_ball text; v_total integer;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar recompensas.'; end if;
 v_week:=(now() at time zone 'Europe/Madrid')::date-(extract(isodow from (now() at time zone 'Europe/Madrid')::date)::integer-1);
 v_prev:=v_week-7;
 with best as (
  select s.user_id,max(s.score)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_scores s where s.mode_seconds=60 and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid' group by s.user_id
 ), ranked as (select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from best)
 select pos,score into v_rank,v_score from ranked where user_id=v_user;
 if v_rank is null then raise exception 'Necesitas una marca en la semana anterior para reclamar.'; end if;
 v_coins_award:=case when v_rank=1 then 100 when v_rank=2 then 60 when v_rank=3 then 40 else 10 end;
 v_ball:=case when v_rank=1 then 'weeklychamp' else null end;
 insert into public.basketball_weekly_claims(user_id,week_start,reward)
 values(v_user,v_prev,case v_rank when 1 then 'weekly_first' when 2 then 'weekly_second' when 3 then 'weekly_third' else 'weekly_participation' end)
 on conflict(user_id,week_start) do nothing;
 if not found then raise exception 'Ya has reclamado la recompensa de esta semana.'; end if;
 update public.basketball_profiles set
  owned_balls=case when v_ball is not null and not(v_ball=any(owned_balls)) then array_append(owned_balls,v_ball) else owned_balls end,
  coins=coins+v_coins_award,updated_at=now()
 where user_id=v_user returning coins into v_total;
 if not found then raise exception 'No se encontró tu perfil de jugador.'; end if;
 return jsonb_build_object('rank',v_rank,'score',v_score,'coins_awarded',v_coins_award,'coins_total',v_total,'reward',v_ball,'week_start',v_prev);
end; $fn$;

create or replace function public.basketball_claim_monthly_reward()
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
 v_user uuid:=auth.uid(); v_start date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_prev date; v_division text; v_rank integer; v_score integer; v_coins_award integer; v_ball text; v_total integer;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar recompensas.'; end if;
 v_prev:=(v_start-interval '1 month')::date;
 select division into v_division from public.basketball_monthly_leagues where user_id=v_user and season_start=v_prev;
 if v_division is null then raise exception 'No participaste en la temporada anterior.'; end if;
 with best as (
  select m.user_id,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=m.user_id and s2.mode_seconds=60 and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60 and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_prev and m.division=v_division group by m.user_id
 ), ranked as (select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from best)
 select pos,score into v_rank,v_score from ranked where user_id=v_user;
 if v_rank is null then raise exception 'Necesitas una marca en la temporada anterior.'; end if;
 v_coins_award:=case when v_rank=1 then 150 when v_rank=2 then 100 when v_rank=3 then 60 else 25 end;
 v_ball:=case when v_rank=1 then 'monthlychamp' else null end;
 insert into public.basketball_monthly_claims(user_id,season_start,reward)
 values(v_user,v_prev,case v_rank when 1 then 'monthly_first' when 2 then 'monthly_second' when 3 then 'monthly_third' else 'monthly_participation' end)
 on conflict(user_id,season_start) do nothing;
 if not found then raise exception 'Ya has reclamado la recompensa mensual.'; end if;
 update public.basketball_profiles set
  owned_balls=case when v_ball is not null and not(v_ball=any(owned_balls)) then array_append(owned_balls,v_ball) else owned_balls end,
  coins=coins+v_coins_award,updated_at=now()
 where user_id=v_user returning coins into v_total;
 if not found then raise exception 'No se encontró tu perfil de jugador.'; end if;
 return jsonb_build_object('rank',v_rank,'division',v_division,'score',v_score,'coins_awarded',v_coins_award,'coins_total',v_total,'reward',v_ball,'season_start',v_prev);
end; $fn$;

revoke all on function public.basketball_claim_weekly_reward() from public,anon;
revoke all on function public.basketball_claim_monthly_reward() from public,anon;
grant execute on function public.basketball_claim_weekly_reward() to authenticated;
grant execute on function public.basketball_claim_monthly_reward() to authenticated;
