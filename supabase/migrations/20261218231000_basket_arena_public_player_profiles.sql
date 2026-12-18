create or replace function public.basketball_public_player_profile(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with score_stats as (
 select s.user_id,(array_agg(s.player_name order by s.created_at desc))[1] as player_name,
        count(*)::integer as total_games,coalesce(sum(s.made),0)::integer as total_baskets,
        coalesce(sum(s.shots),0)::integer as total_shots,coalesce(max(s.best_streak),0)::integer as best_streak,
        coalesce(max(s.score),0)::integer as best_score,max(s.created_at) as last_played
 from public.basketball_scores s where s.user_id=p_user_id group by s.user_id
),
progress as (select p.xp,p.total_games,p.total_baskets,p.total_shots,p.best_streak from public.basketball_player_progress p where p.user_id=p_user_id),
badge_data as (
 select coalesce(jsonb_agg(jsonb_build_object('id',b.badge_id,'earned_at',b.earned_at) order by b.earned_at),'[]'::jsonb) badges,count(*)::integer badge_count
 from public.basketball_player_badges b where b.user_id=p_user_id
),
division as (
 select l.division from public.basketball_monthly_leagues l
 where l.user_id=p_user_id and l.season_start=date_trunc('month',now() at time zone 'Europe/Madrid')::date limit 1
),
trophies as (
 select ((select count(*) from public.basketball_weekly_claims w where w.user_id=p_user_id and w.reward in ('weekly_first','weeklychamp'))+
         (select count(*) from public.basketball_monthly_claims m where m.user_id=p_user_id and m.reward in ('monthly_first','monthlychamp')))::integer championships
)
select case when ss.user_id is null then null else jsonb_build_object(
 'player_name',coalesce(nullif(ss.player_name,''),'Jugador'),
 'level',floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,
 'xp',coalesce(pr.xp,0),
 'level_xp',coalesce(pr.xp,0)-100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer*(floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer-1)/2,
 'next_level_xp',100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,
 'total_games',coalesce(pr.total_games,ss.total_games),'total_baskets',coalesce(pr.total_baskets,ss.total_baskets),
 'total_shots',coalesce(pr.total_shots,ss.total_shots),'best_streak',coalesce(pr.best_streak,ss.best_streak),
 'best_score',ss.best_score,'division',d.division,'badge_count',bd.badge_count,'badges',bd.badges,
 'championships',t.championships,'last_played',ss.last_played
) end
from (select 1) seed left join score_stats ss on true left join progress pr on true
cross join badge_data bd left join division d on true cross join trophies t;
$$;
revoke all on function public.basketball_public_player_profile(uuid) from public;
grant execute on function public.basketball_public_player_profile(uuid) to anon,authenticated;