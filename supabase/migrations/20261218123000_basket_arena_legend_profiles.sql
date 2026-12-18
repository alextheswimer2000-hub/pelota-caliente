-- Basket Arena: public legend profiles and public Hall of Fame links

CREATE OR REPLACE FUNCTION public.basketball_hall_of_fame()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with titles as (
 select user_id,count(*)::integer titles,
 count(*) filter(where source='ELO')::integer elo_titles,
 count(*) filter(where source='SEMANAL')::integer weekly_titles,
 count(*) filter(where source='MENSUAL')::integer monthly_titles
 from (
  select w.user_id,'SEMANAL'::text source from public.basketball_weekly_claims w where w.reward in ('weekly_first','weeklychamp')
  union all select m.user_id,'MENSUAL'::text from public.basketball_monthly_claims m where m.reward in ('monthly_first','monthlychamp')
  union all select e.user_id,'ELO'::text from public.basketball_duel_elo_season_results e where e.is_champion=true
 ) earned group by user_id
),
elo_rank as (
 select row_number() over(order by r.rating desc,r.wins desc,r.games desc,p.username)::integer rank,
 p.username,r.rating,r.peak_rating,r.games,r.wins,r.losses,r.draws,
 case when r.rating>=1700 then 'Élite' when r.rating>=1500 then 'Platino' when r.rating>=1300 then 'Oro' when r.rating>=1100 then 'Plata' else 'Bronce' end division,
 ps.public_code::text public_code
 from public.basketball_duel_ratings r join public.profiles p on p.id=r.user_id
 left join public.basketball_player_public_settings ps on ps.user_id=r.user_id and ps.is_public=true
 where r.games>0
),
hall_rank as (
 select row_number() over(order by coalesce(t.titles,0) desc,coalesce(e.rating,1000) desc,p.username)::integer rank,
 p.username,coalesce(t.titles,0)::integer titles,coalesce(t.elo_titles,0)::integer elo_titles,
 coalesce(t.weekly_titles,0)::integer weekly_titles,coalesce(t.monthly_titles,0)::integer monthly_titles,
 coalesce(e.rating,1000)::integer rating,ps.public_code::text public_code
 from public.profiles p left join titles t on t.user_id=p.id
 left join public.basketball_duel_ratings e on e.user_id=p.id
 left join public.basketball_player_public_settings ps on ps.user_id=p.id and ps.is_public=true
 where coalesce(t.titles,0)>0
),
records as (
 select row_number() over(order by s.score desc,s.best_streak desc,s.created_at asc)::integer rank,
 p.username,s.score,s.best_streak,s.difficulty,s.mode_seconds
 from public.basketball_scores s join public.profiles p on p.id=s.user_id where s.score>0
)
select jsonb_build_object(
 'elo_leaders',coalesce((select jsonb_agg(to_jsonb(x) order by x.rank) from (select * from elo_rank order by rank limit 10)x),'[]'::jsonb),
 'champions',coalesce((select jsonb_agg(to_jsonb(x) order by x.rank) from (select * from hall_rank order by rank limit 10)x),'[]'::jsonb),
 'records',coalesce((select jsonb_agg(to_jsonb(x) order by x.rank) from (select * from records order by rank limit 10)x),'[]'::jsonb)
);
$function$

REVOKE ALL ON FUNCTION public.basketball_hall_of_fame() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.basketball_hall_of_fame() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.basketball_public_player_profile(p_public_code text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with target as (
 select s.user_id from public.basketball_player_public_settings s
 where s.public_code::text=p_public_code and s.is_public=true
),
score_stats as (
 select s.user_id,(array_agg(s.player_name order by s.created_at desc))[1] player_name,
 count(*)::integer total_games,coalesce(sum(s.made),0)::integer total_baskets,
 coalesce(sum(s.shots),0)::integer total_shots,coalesce(max(s.best_streak),0)::integer best_streak,
 coalesce(max(s.score),0)::integer best_score,max(s.created_at) last_played
 from public.basketball_scores s join target t on t.user_id=s.user_id group by s.user_id
),
progress as (select p.user_id,p.xp,p.total_games,p.total_baskets,p.total_shots,p.best_streak from public.basketball_player_progress p join target t on t.user_id=p.user_id),
badge_data as (
 select b.user_id,coalesce(jsonb_agg(jsonb_build_object('id',b.badge_id,'earned_at',b.earned_at) order by b.earned_at),'[]'::jsonb) badges,
 count(*)::integer badge_count from public.basketball_player_badges b join target t on t.user_id=b.user_id group by b.user_id
),
division as (
 select l.user_id,l.division from public.basketball_monthly_leagues l join target t on t.user_id=l.user_id
 where l.season_start=date_trunc('month',now() at time zone 'Europe/Madrid')::date limit 1
),
elo as (
 select t.user_id,coalesce(r.rating,1000)::integer rating,coalesce(r.peak_rating,1000)::integer peak_rating,
 coalesce(r.games,0)::integer elo_games,coalesce(r.wins,0)::integer elo_wins,
 coalesce(r.losses,0)::integer elo_losses,coalesce(r.draws,0)::integer elo_draws
 from target t left join public.basketball_duel_ratings r on r.user_id=t.user_id
),
trophies as (
 select t.user_id,
 ((select count(*) from public.basketball_weekly_claims w where w.user_id=t.user_id and w.reward in ('weekly_first','weeklychamp'))+
 (select count(*) from public.basketball_monthly_claims m where m.user_id=t.user_id and m.reward in ('monthly_first','monthlychamp'))+
 (select count(*) from public.basketball_duel_elo_season_results e where e.user_id=t.user_id and e.is_champion))::integer championships,
 (select count(*) from public.basketball_duel_elo_season_results e where e.user_id=t.user_id and e.is_champion)::integer elo_titles
 from target t
),
elo_history as (
 select t.user_id,coalesce(jsonb_agg(jsonb_build_object(
 'date',h.created_at,'before',h.rating_before,'after',h.rating_after,'delta',h.rating_delta,'outcome',h.outcome
 ) order by h.created_at desc) filter (where h.match_id is not null),'[]'::jsonb) entries
 from target t left join lateral (
  select * from public.basketball_duel_rating_history h where h.user_id=t.user_id
  order by h.created_at desc limit 12
 ) h on true group by t.user_id
),
season_history as (
 select t.user_id,coalesce(jsonb_agg(jsonb_build_object(
 'season',to_char(e.season_start,'YYYY-MM'),'division',e.division,'rank',e.division_rank,
 'rating',e.rating,'games',e.games,'wins',e.wins,'champion',e.is_champion
 ) order by e.season_start desc) filter (where e.season_start is not null),'[]'::jsonb) entries
 from target t left join lateral (
  select * from public.basketball_duel_elo_season_results e where e.user_id=t.user_id
  order by e.season_start desc limit 12
 ) e on true group by t.user_id
),
personal_records as (
 select t.user_id,coalesce(jsonb_agg(jsonb_build_object(
 'score',x.score,'best_streak',x.best_streak,'difficulty',x.difficulty,
 'mode_seconds',x.mode_seconds,'date',x.created_at
 ) order by x.score desc,x.best_streak desc,x.created_at asc) filter (where x.id is not null),'[]'::jsonb) entries
 from target t left join lateral (
  select * from public.basketball_scores s where s.user_id=t.user_id
  order by s.score desc,s.best_streak desc,s.created_at asc limit 5
 ) x on true group by t.user_id
)
select case when ss.user_id is null then null else jsonb_build_object(
 'player_name',coalesce(nullif(ss.player_name,''),'Jugador'),
 'level',floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,'xp',coalesce(pr.xp,0),
 'level_xp',coalesce(pr.xp,0)-100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer*(floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer-1)/2,
 'next_level_xp',100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,
 'total_games',coalesce(pr.total_games,ss.total_games),'total_baskets',coalesce(pr.total_baskets,ss.total_baskets),
 'total_shots',coalesce(pr.total_shots,ss.total_shots),'best_streak',coalesce(pr.best_streak,ss.best_streak),
 'best_score',ss.best_score,'division',d.division,'badge_count',coalesce(bd.badge_count,0),
 'badges',coalesce(bd.badges,'[]'::jsonb),'championships',t.championships,'last_played',ss.last_played,
 'elo_rating',e.rating,'elo_peak',e.peak_rating,'elo_games',e.elo_games,'elo_wins',e.elo_wins,
 'elo_losses',e.elo_losses,'elo_draws',e.elo_draws,
 'elo_win_rate',case when e.elo_games>0 then round(100.0*e.elo_wins/e.elo_games,1) else 0 end,
 'elo_division',case when e.rating>=1700 then 'Élite' when e.rating>=1500 then 'Platino' when e.rating>=1300 then 'Oro' when e.rating>=1100 then 'Plata' else 'Bronce' end,
 'elo_titles',t.elo_titles,'elo_history',eh.entries,'season_history',sh.entries,'personal_records',rr.entries
) end
from score_stats ss left join progress pr on pr.user_id=ss.user_id
left join badge_data bd on bd.user_id=ss.user_id left join division d on d.user_id=ss.user_id
left join trophies t on t.user_id=ss.user_id left join elo e on e.user_id=ss.user_id
left join elo_history eh on eh.user_id=ss.user_id left join season_history sh on sh.user_id=ss.user_id
left join personal_records rr on rr.user_id=ss.user_id;
$function$

REVOKE ALL ON FUNCTION public.basketball_public_player_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.basketball_public_player_profile(text) TO anon, authenticated;

