drop function if exists public.basketball_leaderboard_progress(text,smallint);
create or replace function public.basketball_leaderboard_progress(p_difficulty text,p_mode_seconds integer)
returns table(player_name text,score integer,created_at timestamptz,level integer,badge_count integer,badges jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (s.user_id)
      s.user_id,s.player_name,s.score,s.created_at
    from public.basketball_scores s
    where s.difficulty=p_difficulty and s.mode_seconds=p_mode_seconds
      and p_difficulty in ('easy','medium','hard') and p_mode_seconds in (30,60)
    order by s.user_id,s.score desc,s.created_at asc
  )
  select b.player_name,b.score,b.created_at,
    greatest(1,floor((1+sqrt(1+8.0*coalesce(p.xp,0)/100))/2)::integer) as level,
    coalesce(bc.badge_count,0)::integer as badge_count,
    coalesce(bj.badges,'[]'::jsonb) as badges
  from best b
  left join public.basketball_player_progress p on p.user_id=b.user_id
  left join lateral (
    select count(*) as badge_count from public.basketball_player_badges x where x.user_id=b.user_id
  ) bc on true
  left join lateral (
    select jsonb_agg(x.badge_id order by x.earned_at desc) as badges
    from (select badge_id,earned_at from public.basketball_player_badges where user_id=b.user_id order by earned_at desc limit 3) x
  ) bj on true
  order by b.score desc,b.created_at asc
  limit 10;
$$;
revoke all on function public.basketball_leaderboard_progress(text,integer) from public;
grant execute on function public.basketball_leaderboard_progress(text,smallint) to anon,authenticated;