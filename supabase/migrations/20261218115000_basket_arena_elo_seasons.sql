-- Temporadas mensuales ELO, podios por división y recompensas reclamables.
create schema if not exists private;

create table public.basketball_duel_elo_seasons(
 season_start date primary key,
 season_end date not null,
 closed_at timestamptz,
 created_at timestamptz not null default now(),
 check(season_end>=season_start)
);
create table public.basketball_duel_elo_season_results(
 season_start date not null references public.basketball_duel_elo_seasons(season_start) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 division text not null check(division in('Bronce','Plata','Oro','Platino','Élite')),
 division_rank integer not null check(division_rank>0),
 rating integer not null,
 games integer not null,
 wins integer not null,
 losses integer not null,
 draws integer not null,
 reward_coins integer not null,
 is_champion boolean not null default false,
 claimed_at timestamptz,
 primary key(season_start,user_id),
 unique(season_start,division,division_rank)
);
alter table public.basketball_duel_elo_seasons enable row level security;
alter table public.basketball_duel_elo_season_results enable row level security;
revoke all on public.basketball_duel_elo_seasons from anon,authenticated;
revoke all on public.basketball_duel_elo_season_results from anon,authenticated;
create index basketball_duel_elo_season_results_rank_idx on public.basketball_duel_elo_season_results(season_start,division,division_rank);

create or replace function private.finalize_basketball_duel_elo_season(p_start date)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_end date:=(p_start+interval '1 month')::date;
begin
 insert into public.basketball_duel_elo_seasons(season_start,season_end)
 values(p_start,(v_end-1)) on conflict(season_start) do nothing;
 if exists(select 1 from public.basketball_duel_elo_seasons where season_start=p_start and closed_at is not null) then return; end if;
 with period_stats as (
  select user_id,count(*)::integer games,count(*) filter(where outcome='win')::integer wins,
   count(*) filter(where outcome='loss')::integer losses,count(*) filter(where outcome='draw')::integer draws
  from public.basketball_duel_rating_history
  where created_at>=p_start::timestamp at time zone 'Europe/Madrid'
   and created_at<v_end::timestamp at time zone 'Europe/Madrid'
  group by user_id
 ), latest as (
  select distinct on(user_id) user_id,rating_after rating
  from public.basketball_duel_rating_history
  where created_at<v_end::timestamp at time zone 'Europe/Madrid'
  order by user_id,created_at desc,match_id desc
 ), base as (
  select s.user_id,l.rating,s.games,s.wins,s.losses,s.draws,
   case when l.rating>=1700 then 'Élite' when l.rating>=1500 then 'Platino'
    when l.rating>=1300 then 'Oro' when l.rating>=1100 then 'Plata' else 'Bronce' end division
  from period_stats s join latest l using(user_id)
 ), ranked as (
  select *,row_number() over(partition by division order by rating desc,wins desc,games desc,user_id)::integer division_rank
  from base
 )
 insert into public.basketball_duel_elo_season_results(season_start,user_id,division,division_rank,rating,games,wins,losses,draws,reward_coins,is_champion)
 select p_start,user_id,division,division_rank,rating,games,wins,losses,draws,
  case when division_rank=1 then 150 when division_rank=2 then 100 when division_rank=3 then 60 else 25 end,
  division_rank=1 from ranked on conflict(season_start,user_id) do nothing;
 update public.basketball_duel_elo_seasons set closed_at=now() where season_start=p_start and closed_at is null;
end;$function$;
revoke all on function private.finalize_basketball_duel_elo_season(date) from public,anon,authenticated;

create or replace function public.basketball_duel_elo_season_status()
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_start date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_prev date; v_rows jsonb:='[]'::jsonb; v_previous jsonb:='[]'::jsonb; v_history jsonb:='[]'::jsonb; v_changes jsonb:='[]'::jsonb;
 v_my_rank integer; v_my_division text; v_my_rating integer; v_can_claim boolean:=false;
begin
 if v_user is null then raise exception 'Inicia sesión para consultar la temporada ELO.'; end if;
 v_prev:=(v_start-interval '1 month')::date;
 perform private.finalize_basketball_duel_elo_season(v_prev);
 insert into public.basketball_duel_elo_seasons(season_start,season_end)
 values(v_start,((v_start+interval '1 month')::date-1)) on conflict(season_start) do nothing;
 with period_stats as (
  select user_id,count(*)::integer games,count(*) filter(where outcome='win')::integer wins,
   count(*) filter(where outcome='loss')::integer losses,count(*) filter(where outcome='draw')::integer draws
  from public.basketball_duel_rating_history
  where created_at>=v_start::timestamp at time zone 'Europe/Madrid'
   and created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
  group by user_id
 ), latest as (
  select distinct on(user_id) user_id,rating_after rating from public.basketball_duel_rating_history
  where created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
  order by user_id,created_at desc,match_id desc
 ), base as (
  select s.user_id,p.username,l.rating,s.games,s.wins,s.losses,s.draws,
   case when l.rating>=1700 then 'Élite' when l.rating>=1500 then 'Platino' when l.rating>=1300 then 'Oro'
    when l.rating>=1100 then 'Plata' else 'Bronce' end division
  from period_stats s join latest l using(user_id) join public.profiles p on p.id=s.user_id
 ), ranked as (
  select *,row_number() over(partition by division order by rating desc,wins desc,games desc,user_id)::integer division_rank from base
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',division_rank,'username',username,'rating',rating,'division',division,
  'games',games,'wins',wins,'losses',losses,'draws',draws) order by
  case division when 'Élite' then 1 when 'Platino' then 2 when 'Oro' then 3 when 'Plata' then 4 else 5 end,division_rank)
  filter(where division_rank<=10),'[]'::jsonb),
  max(division_rank) filter(where user_id=v_user) into v_rows,v_my_rank from ranked;
 select rating,case when rating>=1700 then 'Élite' when rating>=1500 then 'Platino' when rating>=1300 then 'Oro'
  when rating>=1100 then 'Plata' else 'Bronce' end into v_my_rating,v_my_division
 from public.basketball_duel_ratings where user_id=v_user;
 select coalesce(jsonb_agg(jsonb_build_object('rank',r.division_rank,'username',p.username,'rating',r.rating,
  'division',r.division,'games',r.games,'wins',r.wins,'reward_coins',r.reward_coins,'is_champion',r.is_champion,
  'claimed',r.claimed_at is not null) order by
  case r.division when 'Élite' then 1 when 'Platino' then 2 when 'Oro' then 3 when 'Plata' then 4 else 5 end,r.division_rank),'[]'::jsonb)
 into v_previous from public.basketball_duel_elo_season_results r join public.profiles p on p.id=r.user_id
 where r.season_start=v_prev and r.division_rank<=3;
 select coalesce(jsonb_agg(jsonb_build_object('season_start',h.season_start,'champions',h.champions) order by h.season_start desc),'[]'::jsonb)
 into v_history from (
  select r.season_start,jsonb_agg(jsonb_build_object('username',p.username,'division',r.division,'rating',r.rating) order by r.division) champions
  from public.basketball_duel_elo_season_results r join public.profiles p on p.id=r.user_id
  where r.division_rank=1 and r.season_start<v_prev and r.season_start>=(v_start-interval '7 months')::date
  group by r.season_start
 ) h;
 select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'from',r.division,
  'to',case when x.rating>=1700 then 'Élite' when x.rating>=1500 then 'Platino' when x.rating>=1300 then 'Oro'
   when x.rating>=1100 then 'Plata' else 'Bronce' end,'rating',x.rating,
  'movement',case when
   (case when x.rating>=1700 then 5 when x.rating>=1500 then 4 when x.rating>=1300 then 3 when x.rating>=1100 then 2 else 1 end)>
   (case r.division when 'Bronce' then 1 when 'Plata' then 2 when 'Oro' then 3 when 'Platino' then 4 else 5 end)
   then 'promotion' else 'relegation' end) order by p.username),'[]'::jsonb)
 into v_changes from public.basketball_duel_elo_season_results r
 join public.basketball_duel_ratings x on x.user_id=r.user_id join public.profiles p on p.id=r.user_id
 where r.season_start=v_prev and r.division<>case when x.rating>=1700 then 'Élite' when x.rating>=1500 then 'Platino'
  when x.rating>=1300 then 'Oro' when x.rating>=1100 then 'Plata' else 'Bronce' end;
 select exists(select 1 from public.basketball_duel_elo_season_results where season_start=v_prev and user_id=v_user and claimed_at is null) into v_can_claim;
 return jsonb_build_object('season_start',v_start,'season_end',((v_start+interval '1 month')::date-1),
  'season_label',to_char(v_start,'YYYY-MM'),'my_rank',v_my_rank,'my_division',v_my_division,'my_rating',v_my_rating,
  'leaderboard',v_rows,'previous_season_start',v_prev,'previous_season_label',to_char(v_prev,'YYYY-MM'),
  'previous_podium',v_previous,'season_history',v_history,'division_changes',v_changes,'can_claim_previous',v_can_claim);
end;$function$;
revoke all on function public.basketball_duel_elo_season_status() from public,anon;
grant execute on function public.basketball_duel_elo_season_status() to authenticated;

create or replace function public.basketball_claim_duel_elo_season_reward()
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_start date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_prev date; v_result public.basketball_duel_elo_season_results%rowtype; v_total integer;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar la recompensa ELO.'; end if;
 v_prev:=(v_start-interval '1 month')::date;
 perform private.finalize_basketball_duel_elo_season(v_prev);
 select * into v_result from public.basketball_duel_elo_season_results
 where season_start=v_prev and user_id=v_user and claimed_at is null for update;
 if not found then raise exception 'No tienes recompensas pendientes de la temporada anterior.'; end if;
 update public.basketball_profiles set coins=coins+v_result.reward_coins,
  owned_balls=case when v_result.is_champion and not('seasonchamp'=any(owned_balls))
   then array_append(owned_balls,'seasonchamp') else owned_balls end,updated_at=now()
 where user_id=v_user returning coins into v_total;
 if not found then raise exception 'No se encontró tu perfil de Basket Arena.'; end if;
 update public.basketball_duel_elo_season_results set claimed_at=now()
 where season_start=v_prev and user_id=v_user and claimed_at is null;
 return jsonb_build_object('season_start',v_prev,'division',v_result.division,'rank',v_result.division_rank,
  'coins_awarded',v_result.reward_coins,'coins_total',v_total,'ball_unlocked',v_result.is_champion,
  'ball_id',case when v_result.is_champion then 'seasonchamp' else null end);
end;$function$;
revoke all on function public.basketball_claim_duel_elo_season_reward() from public,anon;
grant execute on function public.basketball_claim_duel_elo_season_reward() to authenticated;