create schema if not exists private;

create table if not exists public.basketball_player_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  total_games integer not null default 0 check (total_games >= 0),
  total_baskets integer not null default 0 check (total_baskets >= 0),
  total_shots integer not null default 0 check (total_shots >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default now()
);
alter table public.basketball_player_progress enable row level security;
revoke all on public.basketball_player_progress from anon, authenticated, public;

create table if not exists public.basketball_player_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_id text not null,
  earned_at timestamptz not null default now(),
  primary key(user_id,badge_id),
  constraint basketball_player_badges_valid check (badge_id in
    ('first_game','scorer_100','scorer_500','sharpshooter','streak_6','streak_12','veteran_25'))
);
alter table public.basketball_player_badges enable row level security;
revoke all on public.basketball_player_badges from anon, authenticated, public;

create or replace function private.basketball_update_player_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_xp integer;
  v_progress public.basketball_player_progress%rowtype;
begin
  v_xp := 20 + (new.score * 5)
    + case when new.shots >= 5 and new.made::numeric / greatest(new.shots,1) >= 0.60 then 10 else 0 end
    + case when new.best_streak >= 12 then 30 when new.best_streak >= 6 then 15 else 0 end
    + case when new.difficulty = 'medium' then 5 when new.difficulty = 'hard' then 10 else 0 end;

  insert into public.basketball_player_progress
    (user_id,xp,total_games,total_baskets,total_shots,best_streak)
  values
    (new.user_id,v_xp,1,new.score,new.shots,new.best_streak)
  on conflict (user_id) do update set
    xp = public.basketball_player_progress.xp + excluded.xp,
    total_games = public.basketball_player_progress.total_games + 1,
    total_baskets = public.basketball_player_progress.total_baskets + excluded.total_baskets,
    total_shots = public.basketball_player_progress.total_shots + excluded.total_shots,
    best_streak = greatest(public.basketball_player_progress.best_streak, excluded.best_streak),
    updated_at = now()
  returning * into v_progress;

  insert into public.basketball_player_badges(user_id,badge_id)
  select new.user_id, b.badge_id
  from (values
    ('first_game', v_progress.total_games >= 1),
    ('scorer_100', v_progress.total_baskets >= 100),
    ('scorer_500', v_progress.total_baskets >= 500),
    ('sharpshooter', new.shots >= 10 and new.made::numeric / greatest(new.shots,1) >= 0.80),
    ('streak_6', v_progress.best_streak >= 6),
    ('streak_12', v_progress.best_streak >= 12),
    ('veteran_25', v_progress.total_games >= 25)
  ) as b(badge_id,earned)
  where b.earned
  on conflict (user_id,badge_id) do nothing;
  return new;
end;
$$;
revoke all on function private.basketball_update_player_progress() from public, anon, authenticated;

drop trigger if exists basketball_player_progress_on_score on public.basketball_scores;
create trigger basketball_player_progress_on_score
after insert on public.basketball_scores
for each row execute function private.basketball_update_player_progress();

insert into public.basketball_player_progress
  (user_id,xp,total_games,total_baskets,total_shots,best_streak)
select user_id,
  sum(20 + score*5
    + case when shots >= 5 and made::numeric/greatest(shots,1) >= 0.60 then 10 else 0 end
    + case when best_streak >= 12 then 30 when best_streak >= 6 then 15 else 0 end
    + case when difficulty='medium' then 5 when difficulty='hard' then 10 else 0 end),
  count(*)::integer,sum(score)::integer,sum(shots)::integer,max(best_streak)::integer
from public.basketball_scores
group by user_id
on conflict (user_id) do nothing;

insert into public.basketball_player_badges(user_id,badge_id)
select p.user_id,b.badge_id
from public.basketball_player_progress p
cross join lateral (values
 ('first_game',p.total_games>=1),
 ('scorer_100',p.total_baskets>=100),
 ('scorer_500',p.total_baskets>=500),
 ('streak_6',p.best_streak>=6),
 ('streak_12',p.best_streak>=12),
 ('veteran_25',p.total_games>=25)
) b(badge_id,earned)
where b.earned
on conflict(user_id,badge_id) do nothing;

insert into public.basketball_player_badges(user_id,badge_id)
select distinct user_id,'sharpshooter'
from public.basketball_scores
where shots>=10 and made::numeric/greatest(shots,1)>=0.80
on conflict(user_id,badge_id) do nothing;

create or replace function public.basketball_player_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v public.basketball_player_progress%rowtype;
  v_level integer;
  v_current integer;
  v_next integer;
  v_badges jsonb;
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v from public.basketball_player_progress where user_id=v_user;
  if not found then
    v.xp:=0; v.total_games:=0; v.total_baskets:=0; v.total_shots:=0; v.best_streak:=0;
  end if;
  v_level := greatest(1, floor((1 + sqrt(1 + 8.0*v.xp/100))/2)::integer);
  v_current := 100*(v_level-1)*v_level/2;
  v_next := 100*v_level*(v_level+1)/2;
  select coalesce(jsonb_agg(jsonb_build_object('id',b.badge_id,'earned_at',b.earned_at) order by b.earned_at), '[]'::jsonb)
    into v_badges from public.basketball_player_badges b where b.user_id=v_user;
  return jsonb_build_object(
    'xp',v.xp,'level',v_level,'level_xp',v.xp-v_current,'next_level_xp',v_next-v_current,
    'total_games',v.total_games,'total_baskets',v.total_baskets,'total_shots',v.total_shots,
    'best_streak',v.best_streak,'badges',v_badges
  );
end;
$$;
revoke all on function public.basketball_player_profile() from public, anon;
grant execute on function public.basketball_player_profile() to authenticated;