-- Avatares de perfil en los rankings públicos de duelos, ELO y temporadas ELO.
-- Solo devuelve avatares de la lista permitida; no expone user_id ni correo.
create or replace function public.basketball_duel_leaderboard(p_period text default 'season')
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_start timestamptz; v_end timestamptz; v_label text; v_rows jsonb;
begin
 if p_period is null or p_period not in ('season','all_time') then raise exception 'Periodo no válido.'; end if;
 v_start := date_trunc('month', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid';
 v_end := (date_trunc('month', now() at time zone 'Europe/Madrid') + interval '1 month') at time zone 'Europe/Madrid';
 v_label := case when p_period='all_time' then 'Clasificación histórica' else 'Temporada '||to_char(v_start at time zone 'Europe/Madrid','YYYY-MM') end;
 with pairs as (
  select m.id,m.player_one,m.player_two,r1.score score_one,r2.score score_two,greatest(r1.submitted_at,r2.submitted_at) as finished_at
  from public.basketball_duel_matches m
  join public.basketball_duel_results r1 on r1.match_id=m.id and r1.user_id=m.player_one
  join public.basketball_duel_results r2 on r2.match_id=m.id and r2.user_id=m.player_two
  where m.status='completed' and (p_period='all_time' or (greatest(r1.submitted_at,r2.submitted_at)>=v_start and greatest(r1.submitted_at,r2.submitted_at)<v_end))
 ), player_rows as (
  select player_one user_id,score_one points_for,score_two points_against,
   case when score_one>score_two then 1 else 0 end wins,case when score_one<score_two then 1 else 0 end losses,
   case when score_one=score_two then 1 else 0 end draws from pairs
  union all
  select player_two,score_two,score_one,case when score_two>score_one then 1 else 0 end,
   case when score_two<score_one then 1 else 0 end,case when score_two=score_one then 1 else 0 end from pairs
 ), aggregates as (
  select pr.user_id,p.username,case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end avatar,
   count(*)::integer played,sum(pr.wins)::integer wins,sum(pr.losses)::integer losses,sum(pr.draws)::integer draws,
   sum(pr.points_for)::integer points_for,sum(pr.points_against)::integer points_against,max(pr.points_for)::integer best_score,
   round(100.0*sum(pr.wins)/nullif(count(*),0),1) win_rate
  from player_rows pr join public.profiles p on p.id=pr.user_id
  group by pr.user_id,p.username,p.avatar_choice having count(*)>=3
 ), ranked as (
  select row_number() over(order by wins desc,win_rate desc,played desc,points_for desc,username asc)::integer rank,
   username,avatar,played,wins,losses,draws,win_rate,points_for,points_against,best_score from aggregates
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',rank,'username',username,'avatar',avatar,'played',played,
  'wins',wins,'losses',losses,'draws',draws,'win_rate',win_rate,'points_for',points_for,'points_against',points_against,
  'best_score',best_score) order by rank),'[]'::jsonb) into v_rows
 from (select * from ranked order by rank limit 20) top_rows;
 return jsonb_build_object('period',p_period,'season_label',v_label,'minimum_matches',3,'leaderboard',v_rows);
end;$function$;
revoke all on function public.basketball_duel_leaderboard(text) from public;
grant execute on function public.basketball_duel_leaderboard(text) to anon,authenticated;

create or replace function public.basketball_duel_elo_leaderboard()
returns jsonb language sql stable security definer set search_path=''
as $function$
 select jsonb_build_object('leaderboard',coalesce(jsonb_agg(jsonb_build_object('rank',rank,'username',username,'avatar',avatar,
  'rating',rating,'division',division,'games',games,'wins',wins,'losses',losses,'draws',draws,'peak_rating',peak_rating)
  order by rank),'[]'::jsonb))
 from (
  select row_number() over(order by r.rating desc,r.wins desc,r.games desc,p.username)::integer rank,
   p.username,case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end avatar,
   r.rating,r.peak_rating,r.games,r.wins,r.losses,r.draws,
   case when r.rating>=1700 then 'Élite' when r.rating>=1500 then 'Platino' when r.rating>=1300 then 'Oro'
    when r.rating>=1100 then 'Plata' else 'Bronce' end division
  from public.basketball_duel_ratings r join public.profiles p on p.id=r.user_id
  where r.games>0 order by r.rating desc,r.wins desc,r.games desc,p.username limit 20
 ) ranked;
$function$;
revoke all on function public.basketball_duel_elo_leaderboard() from public;
grant execute on function public.basketball_duel_elo_leaderboard() to anon,authenticated;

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
  select s.user_id,p.username,case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end avatar,l.rating,s.games,s.wins,s.losses,s.draws,
   case when l.rating>=1700 then 'Élite' when l.rating>=1500 then 'Platino' when l.rating>=1300 then 'Oro'
    when l.rating>=1100 then 'Plata' else 'Bronce' end division
  from period_stats s join latest l using(user_id) join public.profiles p on p.id=s.user_id
 ), ranked as (
  select *,row_number() over(partition by division order by rating desc,wins desc,games desc,user_id)::integer division_rank from base
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',division_rank,'username',username,'avatar',avatar,'rating',rating,'division',division,
  'games',games,'wins',wins,'losses',losses,'draws',draws) order by
  case division when 'Élite' then 1 when 'Platino' then 2 when 'Oro' then 3 when 'Plata' then 4 else 5 end,division_rank)
  filter(where division_rank<=10),'[]'::jsonb),
  max(division_rank) filter(where user_id=v_user) into v_rows,v_my_rank from ranked;
 select rating,case when rating>=1700 then 'Élite' when rating>=1500 then 'Platino' when rating>=1300 then 'Oro'
  when rating>=1100 then 'Plata' else 'Bronce' end into v_my_rating,v_my_division
 from public.basketball_duel_ratings where user_id=v_user;
 select coalesce(jsonb_agg(jsonb_build_object('rank',r.division_rank,'username',p.username,'avatar',case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end,'rating',r.rating,
  'division',r.division,'games',r.games,'wins',r.wins,'reward_coins',r.reward_coins,'is_champion',r.is_champion,
  'claimed',r.claimed_at is not null) order by
  case r.division when 'Élite' then 1 when 'Platino' then 2 when 'Oro' then 3 when 'Plata' then 4 else 5 end,r.division_rank),'[]'::jsonb)
 into v_previous from public.basketball_duel_elo_season_results r join public.profiles p on p.id=r.user_id
 where r.season_start=v_prev and r.division_rank<=3;
 select coalesce(jsonb_agg(jsonb_build_object('season_start',h.season_start,'champions',h.champions) order by h.season_start desc),'[]'::jsonb)
 into v_history from (
  select r.season_start,jsonb_agg(jsonb_build_object('username',p.username,'avatar',case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end,'division',r.division,'rating',r.rating) order by r.division) champions
  from public.basketball_duel_elo_season_results r join public.profiles p on p.id=r.user_id
  where r.division_rank=1 and r.season_start<v_prev and r.season_start>=(v_start-interval '7 months')::date
  group by r.season_start
 ) h;
 select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'avatar',case when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice else '⚽' end,'from',r.division,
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
