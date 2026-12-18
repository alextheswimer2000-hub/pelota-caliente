create or replace function public.basketball_duel_history()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
 v_uid uuid := auth.uid();
 v_stats jsonb;
 v_matches jsonb;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 with mine as (
  select r.match_id,r.score,r.shots,r.best_streak,r.submitted_at,m.status,m.created_at,
   m.duration_seconds,m.difficulty,
   case when m.player_one=v_uid then m.player_two else m.player_one end as opponent_id,
   other.score as opponent_score,op.username as opponent
  from public.basketball_duel_results r
  join public.basketball_duel_matches m on m.id=r.match_id
  left join public.basketball_duel_results other on other.match_id=r.match_id and other.user_id<>v_uid
  left join public.profiles op on op.id=case when m.player_one=v_uid then m.player_two else m.player_one end
  where r.user_id=v_uid
 ), classified as (
  select *,case when status<>'completed' or opponent_score is null then 'pending'
   when score>opponent_score then 'won' when score<opponent_score then 'lost' else 'draw' end outcome
  from mine
 )
 select jsonb_build_object(
  'total',count(*),'won',count(*) filter(where outcome='won'),
  'lost',count(*) filter(where outcome='lost'),'draws',count(*) filter(where outcome='draw'),
  'pending',count(*) filter(where outcome='pending'),
  'win_rate',case when count(*) filter(where outcome in ('won','lost','draw'))=0 then 0
   else round(100.0*count(*) filter(where outcome='won')/
    count(*) filter(where outcome in ('won','lost','draw')),1) end,
  'best_score',coalesce(max(score),0),'best_streak',coalesce(max(best_streak),0)
 ) into v_stats from classified;
 with mine as (
  select r.match_id,r.score,r.shots,r.best_streak,r.submitted_at,m.status,m.created_at,
   m.duration_seconds,m.difficulty,other.score as opponent_score,op.username as opponent
  from public.basketball_duel_results r
  join public.basketball_duel_matches m on m.id=r.match_id
  left join public.basketball_duel_results other on other.match_id=r.match_id and other.user_id<>v_uid
  left join public.profiles op on op.id=case when m.player_one=v_uid then m.player_two else m.player_one end
  where r.user_id=v_uid
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'match_id',match_id,'opponent',coalesce(opponent,'Jugador'),'score',score,
  'opponent_score',opponent_score,'shots',shots,'best_streak',best_streak,
  'duration',duration_seconds,'difficulty',difficulty,'status',status,
  'outcome',case when status<>'completed' or opponent_score is null then 'pending'
   when score>opponent_score then 'won' when score<opponent_score then 'lost' else 'draw' end,
  'played_at',coalesce(submitted_at,created_at)
 ) order by submitted_at desc nulls last,created_at desc),'[]'::jsonb)
 into v_matches from mine;
 return jsonb_build_object('stats',v_stats,'matches',v_matches);
end;
$function$;
revoke all on function public.basketball_duel_history() from public;
revoke all on function public.basketball_duel_history() from anon;
grant execute on function public.basketball_duel_history() to authenticated;