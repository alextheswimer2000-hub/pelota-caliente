-- Salón de la Fama público: campeones oficiales, élite ELO y récords históricos.
-- Sólo publica nombres de usuario y estadísticas competitivas; no expone identificadores ni datos privados.
create or replace function public.basketball_hall_of_fame()
returns jsonb language sql stable security definer set search_path=''
as $function$
with titles as (
 select user_id,count(*)::integer titles,
  count(*) filter(where source='ELO')::integer elo_titles,
  count(*) filter(where source='SEMANAL')::integer weekly_titles,
  count(*) filter(where source='MENSUAL')::integer monthly_titles
 from (
  select w.user_id,'SEMANAL'::text source from public.basketball_weekly_claims w where w.reward in ('weekly_first','weeklychamp')
  union all
  select m.user_id,'MENSUAL'::text from public.basketball_monthly_claims m where m.reward in ('monthly_first','monthlychamp')
  union all
  select e.user_id,'ELO'::text from public.basketball_duel_elo_season_results e where e.is_champion=true
 ) earned group by user_id
),
elo_rank as (
 select row_number() over(order by r.rating desc,r.wins desc,r.games desc,p.username)::integer rank,
  p.username,r.rating,r.peak_rating,r.games,r.wins,r.losses,r.draws,
  case when r.rating>=1700 then 'Élite' when r.rating>=1500 then 'Platino' when r.rating>=1300 then 'Oro' when r.rating>=1100 then 'Plata' else 'Bronce' end division
 from public.basketball_duel_ratings r join public.profiles p on p.id=r.user_id where r.games>0
),
hall_rank as (
 select row_number() over(order by coalesce(t.titles,0) desc,coalesce(e.rating,1000) desc,p.username)::integer rank,
  p.username,coalesce(t.titles,0)::integer titles,coalesce(t.elo_titles,0)::integer elo_titles,
  coalesce(t.weekly_titles,0)::integer weekly_titles,coalesce(t.monthly_titles,0)::integer monthly_titles,
  coalesce(e.rating,1000)::integer rating
 from public.profiles p left join titles t on t.user_id=p.id left join public.basketball_duel_ratings e on e.user_id=p.id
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
$function$;
revoke all on function public.basketball_hall_of_fame() from public;
grant execute on function public.basketball_hall_of_fame() to anon,authenticated;
