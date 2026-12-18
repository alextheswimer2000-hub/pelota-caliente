-- Weekly Basket Arena competition: best 60-second score, Monday-to-Monday (Europe/Madrid).
create table if not exists public.basketball_weekly_claims (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 week_start date not null,
 reward text not null default 'weeklychamp',
 claimed_at timestamptz not null default now(),
 unique(user_id,week_start)
);
alter table public.basketball_weekly_claims enable row level security;
revoke all on public.basketball_weekly_claims from anon,authenticated;
create index if not exists basketball_scores_weekly_idx on public.basketball_scores(mode_seconds,created_at desc,score desc);

create or replace function public.basketball_weekly_event_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_today date:=(now() at time zone 'Europe/Madrid')::date;
 v_week date; v_prev date; v_rows jsonb:='[]'::jsonb; v_rank integer;
 v_prev_winner uuid; v_prev_winner_name text; v_prev_winner_score integer; v_prev_claimed boolean:=false;
begin
 if v_user is null then raise exception 'Inicia sesión para participar en el evento semanal.'; end if;
 v_week:=v_today-(extract(isodow from v_today)::integer-1); v_prev:=v_week-7;
 with best as (
  select s.user_id,coalesce(max(nullif(s.player_name,'')),'Jugador') as player_name,
   max(s.score)::integer as score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.created_at>=v_week::timestamp at time zone 'Europe/Madrid' and s2.created_at<(v_week+7)::timestamp at time zone 'Europe/Madrid')) as achieved_at
  from public.basketball_scores s where s.mode_seconds=60 and s.created_at>=v_week::timestamp at time zone 'Europe/Madrid' and s.created_at<(v_week+7)::timestamp at time zone 'Europe/Madrid' group by s.user_id
 ), ranked as (select *,row_number() over(order by score desc,achieved_at asc,user_id) as pos from best)
 select coalesce(jsonb_agg(jsonb_build_object('rank',pos,'player_name',player_name,'score',score) order by pos) filter(where pos<=10),'[]'::jsonb),
  max(pos) filter(where user_id=v_user) into v_rows,v_rank from ranked;
 with best as (
  select s.user_id,coalesce(max(nullif(s.player_name,'')),'Jugador') as player_name,max(s.score)::integer as score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) as achieved_at
  from public.basketball_scores s where s.mode_seconds=60 and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid' group by s.user_id
 )
 select user_id,player_name,score into v_prev_winner,v_prev_winner_name,v_prev_winner_score from best order by score desc,achieved_at asc,user_id limit 1;
 select exists(select 1 from public.basketball_weekly_claims where user_id=v_user and week_start=v_prev) into v_prev_claimed;
 return jsonb_build_object('week_start',v_week,'week_end',v_week+6,'leaderboard',v_rows,'my_rank',v_rank,'previous_week_start',v_prev,'previous_winner',v_prev_winner_name,'previous_winner_score',v_prev_winner_score,'can_claim_previous',v_prev_winner=v_user and not v_prev_claimed,'previous_claimed',v_prev_claimed);
end; $$;

create or replace function public.basketball_claim_weekly_reward()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_today date:=(now() at time zone 'Europe/Madrid')::date;
 v_week date; v_prev date; v_winner uuid; v_score integer; v_coins integer;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar el premio.'; end if;
 v_week:=v_today-(extract(isodow from v_today)::integer-1); v_prev:=v_week-7;
 select user_id,score into v_winner,v_score from (
  select s.user_id,max(s.score)::integer as score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2 where s2.user_id=s.user_id and s2.mode_seconds=60 and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s2.created_at<v_week::timestamp at time zone 'Europe/Madrid')) as achieved_at
  from public.basketball_scores s where s.mode_seconds=60 and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid' and s.created_at<v_week::timestamp at time zone 'Europe/Madrid' group by s.user_id
 ) ranked order by score desc,achieved_at asc,user_id limit 1;
 if v_winner is distinct from v_user then raise exception 'Esta semana el premio está reservado al campeón de la clasificación anterior.'; end if;
 insert into public.basketball_weekly_claims(user_id,week_start,reward) values(v_user,v_prev,'weeklychamp') on conflict(user_id,week_start) do nothing;
 if not found then raise exception 'El premio de esta semana ya está reclamado.'; end if;
 update public.basketball_profiles set owned_balls=case when 'weeklychamp'=any(owned_balls) then owned_balls else array_append(owned_balls,'weeklychamp') end,coins=coins+100,updated_at=now() where user_id=v_user returning coins into v_coins;
 return jsonb_build_object('reward','weeklychamp','coins_awarded',100,'coins_total',v_coins,'week_start',v_prev,'score',v_score);
end; $$;
revoke all on function public.basketball_weekly_event_status() from public,anon;
grant execute on function public.basketball_weekly_event_status() to authenticated;
revoke all on function public.basketball_claim_weekly_reward() from public,anon;
grant execute on function public.basketball_claim_weekly_reward() to authenticated;
