create or replace function private.basketball_enrich_rank_rows(p_rows jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(
  (e.value - 'user_id') || jsonb_build_object(
   'level',greatest(1,floor((1+sqrt(1+8.0*coalesce(p.xp,0)/100))/2)::integer),
   'badge_count',coalesce(bc.n,0),'badges',coalesce(bj.items,'[]'::jsonb)
  ) order by (e.value->>'rank')::integer
 ),'[]'::jsonb)
 from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) e(value)
 left join public.basketball_player_progress p on p.user_id=(e.value->>'user_id')::uuid
 left join lateral (select count(*)::integer n from public.basketball_player_badges b where b.user_id=(e.value->>'user_id')::uuid) bc on true
 left join lateral (
  select jsonb_agg(x.badge_id order by x.earned_at desc) items
  from (select badge_id,earned_at from public.basketball_player_badges where user_id=(e.value->>'user_id')::uuid order by earned_at desc limit 3) x
 ) bj on true;
$$;
revoke all on function private.basketball_enrich_rank_rows(jsonb) from public,anon,authenticated;
do $$
declare v_def text;
begin
 v_def:=pg_get_functiondef('public.basketball_weekly_event_status()'::regprocedure);
 v_def:=replace(v_def,
  'jsonb_build_object(''rank'',pos,''player_name'',player_name,''score'',score)',
  'jsonb_build_object(''rank'',pos,''player_name'',player_name,''score'',score,''user_id'',user_id)');
 v_def:=replace(v_def,'''leaderboard'',v_rows','''leaderboard'',private.basketball_enrich_rank_rows(v_rows)');
 execute v_def;
 v_def:=pg_get_functiondef('public.basketball_monthly_league_status()'::regprocedure);
 v_def:=replace(v_def,
  'jsonb_build_object(''rank'',pos,''player_name'',player_name,''score'',score)',
  'jsonb_build_object(''rank'',pos,''player_name'',player_name,''score'',score,''user_id'',user_id)');
 v_def:=replace(v_def,'''leaderboard'',v_rows','''leaderboard'',private.basketball_enrich_rank_rows(v_rows)');
 execute v_def;
end $$;