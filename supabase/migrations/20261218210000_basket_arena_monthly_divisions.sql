-- Persistent monthly divisions for Basket Arena. All dates use Europe/Madrid.
create table if not exists public.basketball_monthly_leagues (
 user_id uuid not null references auth.users(id) on delete cascade,
 season_start date not null,
 division text not null check (division in ('bronze','silver','gold','elite')),
 joined_at timestamptz not null default now(),
 primary key(user_id,season_start)
);
create table if not exists public.basketball_monthly_claims (
 user_id uuid not null references auth.users(id) on delete cascade,
 season_start date not null,
 reward text not null default 'monthlychamp',
 claimed_at timestamptz not null default now(),
 primary key(user_id,season_start)
);
alter table public.basketball_monthly_leagues enable row level security;
alter table public.basketball_monthly_claims enable row level security;
revoke all on public.basketball_monthly_leagues from anon,authenticated;
revoke all on public.basketball_monthly_claims from anon,authenticated;
create index if not exists basketball_monthly_leagues_season_division_idx on public.basketball_monthly_leagues(season_start,division);
create index if not exists basketball_scores_monthly_idx on public.basketball_scores(mode_seconds,created_at,user_id,score desc);

CREATE OR REPLACE FUNCTION public.basketball_claim_monthly_reward()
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
 v_winner uuid;
 v_score integer;
 v_coins integer;
begin
 if v_user is null then raise exception 'Inicia sesión para reclamar el premio.'; end if;
 v_prev:=(v_start-interval '1 month')::date;
 select division into v_division from public.basketball_monthly_leagues where user_id=v_user and season_start=v_prev;
 if v_division is null then raise exception 'No participaste en la temporada anterior.'; end if;
 with prev as (
  select m.user_id,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
    where s2.user_id=m.user_id and s2.mode_seconds=60
    and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m
  left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60
   and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
   and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_prev and m.division=v_division group by m.user_id
 ), ranked as (
  select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from prev
 )
 select user_id,score into v_winner,v_score from ranked where pos=1;
 if v_winner is distinct from v_user then raise exception 'El premio corresponde al campeón de tu división anterior.'; end if;
 insert into public.basketball_monthly_claims(user_id,season_start) values(v_user,v_prev)
  on conflict(user_id,season_start) do nothing;
 if not found then raise exception 'El premio mensual ya está reclamado.'; end if;
 update public.basketball_profiles
 set owned_balls=case when 'monthlychamp'=any(owned_balls) then owned_balls else array_append(owned_balls,'monthlychamp') end,
  coins=coins+150,updated_at=now()
 where user_id=v_user returning coins into v_coins;
 if not found then raise exception 'No se encontró tu perfil de jugador.'; end if;
 return jsonb_build_object('reward','monthlychamp','coins_awarded',150,'coins_total',v_coins,'score',v_score,'division',v_division);
end; $function$


CREATE OR REPLACE FUNCTION public.basketball_monthly_league_status()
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
 v_start:=date_trunc('month',v_month)::date;
 v_prev:=(v_start-interval '1 month')::date;
 select division into v_division from public.basketball_monthly_leagues
  where user_id=v_user and season_start=v_start;
 if v_division is null then
  with prev as (
   select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
    min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
      where s2.user_id=m.user_id and s2.mode_seconds=60
      and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
      and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
   from public.basketball_monthly_leagues m
   left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60
    and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
   where m.season_start=v_prev group by m.user_id,m.division
  ), ranked as (
   select *,row_number() over(partition by division order by score desc,achieved asc nulls last,user_id) pos,
    count(*) over(partition by division) n from prev
  )
  select division,pos,n into v_prev_division,v_prev_rank,v_prev_size from ranked where user_id=v_user;
  v_division:=case
   when v_prev_division is null then 'bronze'
   when v_prev_size>=5 and v_prev_rank<=3 and v_prev_division='bronze' then 'silver'
   when v_prev_size>=5 and v_prev_rank<=3 and v_prev_division='silver' then 'gold'
   when v_prev_size>=5 and v_prev_rank<=3 and v_prev_division='gold' then 'elite'
   when v_prev_size>=5 and v_prev_rank>v_prev_size-3 and v_prev_division='elite' then 'gold'
   when v_prev_size>=5 and v_prev_rank>v_prev_size-3 and v_prev_division='gold' then 'silver'
   when v_prev_size>=5 and v_prev_rank>v_prev_size-3 and v_prev_division='silver' then 'bronze'
   else v_prev_division end;
  insert into public.basketball_monthly_leagues(user_id,season_start,division)
   values(v_user,v_start,v_division) on conflict(user_id,season_start) do nothing;
  select division into v_division from public.basketball_monthly_leagues where user_id=v_user and season_start=v_start;
 end if;

 with cur as (
  select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
    where s2.user_id=m.user_id and s2.mode_seconds=60
    and s2.created_at>=v_start::timestamp at time zone 'Europe/Madrid'
    and s2.created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid')) achieved,
   coalesce(max(nullif(s.player_name,'')),'Jugador') player_name
  from public.basketball_monthly_leagues m
  left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60
   and s.created_at>=v_start::timestamp at time zone 'Europe/Madrid'
   and s.created_at<(v_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_start and m.division=v_division group by m.user_id,m.division
 ), ranked as (
  select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos,count(*) over() n from cur
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',pos,'player_name',player_name,'score',score) order by pos) filter(where pos<=10),'[]'::jsonb),
  max(pos) filter(where user_id=v_user),max(n),max(score) filter(where user_id=v_user)
 into v_rows,v_rank,v_size,v_score from ranked;

 -- Previous-season champion is the winner of the user's previous division.
 with prev as (
  select m.user_id,m.division,coalesce(max(s.score),0)::integer score,
   min(s.created_at) filter(where s.score=(select max(s2.score) from public.basketball_scores s2
    where s2.user_id=m.user_id and s2.mode_seconds=60
    and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m
  left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60
   and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
   and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
  where m.season_start=v_prev group by m.user_id,m.division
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
     where s2.user_id=m.user_id and s2.mode_seconds=60
     and s2.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
     and s2.created_at<v_start::timestamp at time zone 'Europe/Madrid')) achieved,
    coalesce(max(nullif(s.player_name,'')),'Jugador') player_name
   from public.basketball_monthly_leagues m
   left join public.basketball_scores s on s.user_id=m.user_id and s.mode_seconds=60
    and s.created_at>=v_prev::timestamp at time zone 'Europe/Madrid'
    and s.created_at<v_start::timestamp at time zone 'Europe/Madrid'
   where m.season_start=v_prev and m.division=v_prev_division
   group by m.user_id,m.division
  ), ranked as (
   select *,row_number() over(order by score desc,achieved asc nulls last,user_id) pos from prev
  )
  select user_id,player_name,score into v_prev_winner_user,v_prev_winner,v_prev_winner_score
   from ranked where pos=1;
 end if;
 select exists(select 1 from public.basketball_monthly_claims where user_id=v_user and season_start=v_prev) into v_claimed;

 return jsonb_build_object(
  'season_start',v_start,'season_end',(v_start+interval '1 month - 1 day')::date,
  'division',v_division,
  'division_label',case v_division when 'bronze' then 'Bronce' when 'silver' then 'Plata' when 'gold' then 'Oro' else 'Élite' end,
  'my_rank',v_rank,'division_size',coalesce(v_size,0),'my_score',coalesce(v_score,0),
  'leaderboard',v_rows,'previous_division',v_prev_division,'previous_rank',v_prev_rank,
  'promotion',case when v_prev_division is null then 'new'
   when (case v_division when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end)>
        (case v_prev_division when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end) then 'promoted'
   when v_division<>v_prev_division then 'relegated' else 'stay' end,
  'previous_champion',v_prev_winner,'previous_champion_score',v_prev_winner_score,
  'can_claim_previous',v_prev_winner_user=v_user and not v_claimed,
  'previous_claimed',v_claimed
 );
end; $function$

revoke all on function public.basketball_monthly_league_status() from public,anon;
revoke all on function public.basketball_claim_monthly_reward() from public,anon;
grant execute on function public.basketball_monthly_league_status() to authenticated;
grant execute on function public.basketball_claim_monthly_reward() to authenticated;
