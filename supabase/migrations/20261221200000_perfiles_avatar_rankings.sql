-- Identidad pública en los rankings de Basket Arena y Porra.
-- Se devuelve solo el nombre público y el avatar permitido; nunca user_id ni correo.
-- La consulta va en SECURITY DEFINER porque profiles mantiene lectura privada.

create or replace function public.basketball_leaderboard_progress_with_avatar(
  p_difficulty text,
  p_mode_seconds integer
)
returns table(
  player_name text,
  score integer,
  created_at timestamptz,
  level integer,
  badge_count integer,
  badges jsonb,
  avatar text
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (s.user_id)
      s.user_id, s.player_name, s.score, s.created_at
    from public.basketball_scores s
    where s.difficulty = p_difficulty
      and s.mode_seconds = p_mode_seconds
      and p_difficulty in ('easy','medium','hard')
      and p_mode_seconds in (30,60)
    order by s.user_id, s.score desc, s.created_at asc
  )
  select
    case
      when pr.username is not null and pr.username not like '%@%' then pr.username
      when b.player_name not like '%@%' then b.player_name
      else 'Jugador'
    end as player_name,
    b.score,
    b.created_at,
    greatest(1,floor((1+sqrt(1+8.0*coalesce(pp.xp,0)/100))/2)::integer) as level,
    coalesce(bc.badge_count,0)::integer as badge_count,
    coalesce(bj.badges,'[]'::jsonb) as badges,
    case when pr.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥')
      then pr.avatar_choice else '⚽' end as avatar
  from best b
  left join public.profiles pr on pr.id = b.user_id
  left join public.basketball_player_progress pp on pp.user_id = b.user_id
  left join lateral (
    select count(*) as badge_count
    from public.basketball_player_badges x where x.user_id = b.user_id
  ) bc on true
  left join lateral (
    select jsonb_agg(x.badge_id order by x.earned_at desc) as badges
    from (
      select badge_id, earned_at from public.basketball_player_badges
      where user_id = b.user_id order by earned_at desc limit 3
    ) x
  ) bj on true
  order by b.score desc, b.created_at asc
  limit 10;
$$;

revoke all on function public.basketball_leaderboard_progress_with_avatar(text,integer) from public;
grant execute on function public.basketball_leaderboard_progress_with_avatar(text,integer) to anon,authenticated;

create or replace function public.porra_ranking(p_week_start date)
returns jsonb
language sql
security definer
set search_path to ''
as $$
  with scored as (
    select p.user_id,
      case when p.home_goals = m.home_goals and p.away_goals = m.away_goals then 5
        when sign(p.home_goals-p.away_goals) = sign(m.home_goals-m.away_goals) then 3
        else 0 end as points,
      (p.home_goals = m.home_goals and p.away_goals = m.away_goals) as exact
    from public.porra_predictions p
    join public.porra_matches m on m.match_id = p.match_id
    where m.status = 'FINISHED'
      and m.home_goals is not null and m.away_goals is not null
      and (m.kickoff at time zone 'Europe/Madrid')::date
        between p_week_start and p_week_start + 6
  )
  select coalesce(jsonb_agg(row order by (row->>'points')::integer desc,(row->>'exact')::integer desc),'[]'::jsonb)
  from (
    select jsonb_build_object(
      'username',case when pr.username is null or pr.username like '%@%' then 'Jugador' else pr.username end,
      'avatar',case when pr.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then pr.avatar_choice else '⚽' end,
      'points',sum(s.points),
      'exact',count(*) filter(where s.exact),
      'played',count(*)
    ) as row
    from scored s
    left join public.profiles pr on pr.id = s.user_id
    group by s.user_id,pr.username,pr.avatar_choice
    order by sum(s.points) desc,count(*) filter(where s.exact) desc
    limit 50
  ) t;
$$;

-- Firma antigua: conserva compatibilidad, pero los resultados del cliente se ignoran.
create or replace function public.porra_ranking(p_results jsonb,p_week_start date)
returns jsonb
language sql security definer set search_path to ''
as $$
  select public.porra_ranking(p_week_start);
$$;

revoke all on function public.porra_ranking(date) from public;
revoke all on function public.porra_ranking(jsonb,date) from public;
grant execute on function public.porra_ranking(date) to anon,authenticated;
grant execute on function public.porra_ranking(jsonb,date) to anon,authenticated;
