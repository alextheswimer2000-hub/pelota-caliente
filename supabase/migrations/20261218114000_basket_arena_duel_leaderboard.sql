create or replace function public.basketball_duel_leaderboard(p_period text default 'season')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
 v_start timestamptz;
 v_end timestamptz;
 v_label text;
 v_rows jsonb;
begin
 if p_period is null or p_period not in ('season','all_time') then raise exception 'Periodo no válido.'; end if;
 v_start := date_trunc('month', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid';
 v_end := (date_trunc('month', now() at time zone 'Europe/Madrid') + interval '1 month') at time zone 'Europe/Madrid';
 v_label := case when p_period='all_time' then 'Clasificación histórica'
  else 'Temporada '||to_char(v_start at time zone 'Europe/Madrid','YYYY-MM') end;
 with pairs as (
  select m.id,m.player_one,m.player_two,r1.score score_one,r2.score score_two,\n   greatest(r1.submitted_at,r2.submitted_at) as finished_at
  from public.basketball_duel_matches m
  join public.basketball_duel_results r1 on r1.match_id=m.id and r1.user_id=m.player_one
  join public.basketball_duel_results r2 on r2.match_id=m.id and r2.user_id=m.player_two
  where m.status='completed' and (p_period='all_time' or (greatest(r1.submitted_at,r2.submitted_at)>=v_start and greatest(r1.submitted_at,r2.submitted_at)<v_end))
 ), player_rows as (
  select player_one user_id,score_one points_for,score_two points_against,
   case when score_one>score_two then 1 else 0 end wins,
   case when score_one<score_two then 1 else 0 end losses,
   case when score_one=score_two then 1 else 0 end draws from pairs
  union all
  select player_two,score_two,score_one,
   case when score_two>score_one then 1 else 0 end,
   case when score_two<score_one then 1 else 0 end,
   case when score_two=score_one then 1 else 0 end from pairs
 ), aggregates as (
  select pr.user_id,p.username,count(*)::integer played,
   sum(pr.wins)::integer wins,sum(pr.losses)::integer losses,sum(pr.draws)::integer draws,
   sum(pr.points_for)::integer points_for,sum(pr.points_against)::integer points_against,
   max(pr.points_for)::integer best_score,
   round(100.0*sum(pr.wins)/nullif(count(*),0),1) win_rate
  from player_rows pr join public.profiles p on p.id=pr.user_id
  group by pr.user_id,p.username having count(*)>=3
 ), ranked as (
  select row_number() over(order by wins desc,win_rate desc,played desc,points_for desc,username asc)::integer rank,
   username,played,wins,losses,draws,win_rate,points_for,points_against,best_score from aggregates
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'rank',rank,'username',username,'played',played,'wins',wins,'losses',losses,
  'draws',draws,'win_rate',win_rate,'points_for',points_for,'points_against',points_against,'best_score',best_score
 ) order by rank),'[]'::jsonb) into v_rows
 from (select * from ranked order by rank limit 20) top_rows;
 return jsonb_build_object('period',p_period,'season_label',v_label,'minimum_matches',3,'leaderboard',v_rows);
end;
$function$;
revoke all on function public.basketball_duel_leaderboard(text) from public;
grant execute on function public.basketball_duel_leaderboard(text) to anon,authenticated;