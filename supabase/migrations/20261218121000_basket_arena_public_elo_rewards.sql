-- Integra el rating ELO en las fichas públicas y las recompensas ELO en el historial personal.
-- La ficha sigue protegida por public_code + is_public; no expone user_id, email ni monedas.
create or replace function public.basketball_public_player_profile(p_public_code text)
returns jsonb language sql stable security definer set search_path=''
as $function$
with target as (select s.user_id from public.basketball_player_public_settings s where s.public_code::text=p_public_code and s.is_public=true),
score_stats as (
 select s.user_id,(array_agg(s.player_name order by s.created_at desc))[1] player_name,count(*)::integer total_games,
 coalesce(sum(s.made),0)::integer total_baskets,coalesce(sum(s.shots),0)::integer total_shots,
 coalesce(max(s.best_streak),0)::integer best_streak,coalesce(max(s.score),0)::integer best_score,max(s.created_at) last_played
 from public.basketball_scores s join target t on t.user_id=s.user_id group by s.user_id
),
progress as (select p.user_id,p.xp,p.total_games,p.total_baskets,p.total_shots,p.best_streak from public.basketball_player_progress p join target t on t.user_id=p.user_id),
badge_data as (select b.user_id,coalesce(jsonb_agg(jsonb_build_object('id',b.badge_id,'earned_at',b.earned_at) order by b.earned_at),'[]'::jsonb) badges,count(*)::integer badge_count from public.basketball_player_badges b join target t on t.user_id=b.user_id group by b.user_id),
division as (select l.user_id,l.division from public.basketball_monthly_leagues l join target t on t.user_id=l.user_id where l.season_start=date_trunc('month',now() at time zone 'Europe/Madrid')::date limit 1),
elo as (select t.user_id,coalesce(r.rating,1000)::integer rating,coalesce(r.peak_rating,1000)::integer peak_rating,coalesce(r.games,0)::integer elo_games,coalesce(r.wins,0)::integer elo_wins,coalesce(r.losses,0)::integer elo_losses,coalesce(r.draws,0)::integer elo_draws from target t left join public.basketball_duel_ratings r on r.user_id=t.user_id),
trophies as (
 select t.user_id,
 ((select count(*) from public.basketball_weekly_claims w where w.user_id=t.user_id and w.reward in ('weekly_first','weeklychamp'))+
 (select count(*) from public.basketball_monthly_claims m where m.user_id=t.user_id and m.reward in ('monthly_first','monthlychamp'))+
 (select count(*) from public.basketball_duel_elo_season_results e where e.user_id=t.user_id and e.is_champion))::integer championships,
 (select count(*) from public.basketball_duel_elo_season_results e where e.user_id=t.user_id and e.is_champion)::integer elo_titles
 from target t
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
 'elo_rating',e.rating,'elo_peak',e.peak_rating,'elo_games',e.elo_games,'elo_wins',e.elo_wins,'elo_losses',e.elo_losses,'elo_draws',e.elo_draws,
 'elo_win_rate',case when e.elo_games>0 then round(100.0*e.elo_wins/e.elo_games,1) else 0 end,
 'elo_division',case when e.rating>=1700 then 'Élite' when e.rating>=1500 then 'Platino' when e.rating>=1300 then 'Oro' when e.rating>=1100 then 'Plata' else 'Bronce' end,
 'elo_titles',t.elo_titles
) end
from score_stats ss left join progress pr on pr.user_id=ss.user_id left join badge_data bd on bd.user_id=ss.user_id
left join division d on d.user_id=ss.user_id left join trophies t on t.user_id=ss.user_id left join elo e on e.user_id=ss.user_id;
$function$;
revoke all on function public.basketball_public_player_profile(text) from public;
grant execute on function public.basketball_public_player_profile(text) to anon,authenticated;

create or replace function public.basketball_reward_history()
returns jsonb language sql stable security definer set search_path=''
as $function$
select coalesce(jsonb_agg(entry order by claimed_at desc),'[]'::jsonb)
from (
 select entry,claimed_at from (
  select jsonb_build_object('type','weekly','period',w.week_start,'claimed_at',w.claimed_at,
   'rank',case w.reward when 'weekly_first' then 1 when 'weeklychamp' then 1 when 'weekly_second' then 2 when 'weekly_third' then 3 else null end,
   'reward',case w.reward when 'weekly_first' then 'Campeón semanal' when 'weeklychamp' then 'Campeón semanal' when 'weekly_second' then 'Segundo puesto semanal' when 'weekly_third' then 'Tercer puesto semanal' else 'Participación semanal' end,
   'coins',case w.reward when 'weekly_first' then 100 when 'weeklychamp' then 100 when 'weekly_second' then 60 when 'weekly_third' then 40 else 10 end,
   'trophy',w.reward in ('weekly_first','weeklychamp')) entry,w.claimed_at
  from public.basketball_weekly_claims w where w.user_id=auth.uid()
  union all
  select jsonb_build_object('type','monthly','period',m.season_start,'claimed_at',m.claimed_at,
   'rank',case m.reward when 'monthly_first' then 1 when 'monthlychamp' then 1 when 'monthly_second' then 2 when 'monthly_third' then 3 else null end,
   'reward',case m.reward when 'monthly_first' then 'Campeón mensual' when 'monthlychamp' then 'Campeón mensual' when 'monthly_second' then 'Segundo puesto mensual' when 'monthly_third' then 'Tercer puesto mensual' else 'Participación mensual' end,
   'coins',case m.reward when 'monthly_first' then 150 when 'monthlychamp' then 150 when 'monthly_second' then 100 when 'monthly_third' then 60 else 25 end,
   'trophy',m.reward in ('monthly_first','monthlychamp')) entry,m.claimed_at
  from public.basketball_monthly_claims m where m.user_id=auth.uid()
  union all
  select jsonb_build_object('type','elo_season','period',e.season_start,'claimed_at',e.claimed_at,
   'rank',e.division_rank,'reward',case when e.is_champion then 'Campeón de temporada ELO · '||e.division
    when e.division_rank=2 then 'Segundo puesto ELO · '||e.division
    when e.division_rank=3 then 'Tercer puesto ELO · '||e.division
    else 'Participación ELO · '||e.division end,
   'coins',e.reward_coins,'trophy',e.is_champion) entry,e.claimed_at
  from public.basketball_duel_elo_season_results e where e.user_id=auth.uid() and e.claimed_at is not null
 ) all_rewards order by claimed_at desc limit 50
) history;
$function$;
revoke all on function public.basketball_reward_history() from public,anon;
grant execute on function public.basketball_reward_history() to authenticated;
