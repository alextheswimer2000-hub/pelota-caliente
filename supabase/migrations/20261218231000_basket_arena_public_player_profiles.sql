-- Perfil público voluntario: código opaco y activación explícita del propietario.
create table if not exists public.basketball_player_public_settings (
 user_id uuid primary key references auth.users(id) on delete cascade,
 public_code uuid not null unique default gen_random_uuid(),
 is_public boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.basketball_player_public_settings enable row level security;
revoke all on public.basketball_player_public_settings from anon,authenticated;
drop function if exists public.basketball_public_player_profile(uuid);
create or replace function public.basketball_set_public_profile_enabled(p_enabled boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code uuid;
begin
 if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
 insert into public.basketball_player_public_settings(user_id,is_public) values(auth.uid(),p_enabled)
 on conflict(user_id) do update set is_public=excluded.is_public,updated_at=now()
 returning public_code into v_code;
 return case when p_enabled then v_code::text else null end;
end; $$;
revoke all on function public.basketball_set_public_profile_enabled(boolean) from public,anon;
grant execute on function public.basketball_set_public_profile_enabled(boolean) to authenticated;
create or replace function public.basketball_public_player_profile(p_public_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
with target as (
 select s.user_id from public.basketball_player_public_settings s
 where s.public_code::text=p_public_code and s.is_public=true
),
score_stats as (
 select s.user_id,(array_agg(s.player_name order by s.created_at desc))[1] as player_name,
 count(*)::integer total_games,coalesce(sum(s.made),0)::integer total_baskets,
 coalesce(sum(s.shots),0)::integer total_shots,coalesce(max(s.best_streak),0)::integer best_streak,
 coalesce(max(s.score),0)::integer best_score,max(s.created_at) last_played
 from public.basketball_scores s join target t on t.user_id=s.user_id group by s.user_id
),
progress as (select p.user_id,p.xp,p.total_games,p.total_baskets,p.total_shots,p.best_streak from public.basketball_player_progress p join target t on t.user_id=p.user_id),
badge_data as (
 select b.user_id,coalesce(jsonb_agg(jsonb_build_object('id',b.badge_id,'earned_at',b.earned_at) order by b.earned_at),'[]'::jsonb) badges,count(*)::integer badge_count
 from public.basketball_player_badges b join target t on t.user_id=b.user_id group by b.user_id
),
division as (select l.user_id,l.division from public.basketball_monthly_leagues l join target t on t.user_id=l.user_id where l.season_start=date_trunc('month',now() at time zone 'Europe/Madrid')::date limit 1),
trophies as (
 select t.user_id,((select count(*) from public.basketball_weekly_claims w where w.user_id=t.user_id and w.reward in ('weekly_first','weeklychamp'))+
 (select count(*) from public.basketball_monthly_claims m where m.user_id=t.user_id and m.reward in ('monthly_first','monthlychamp')))::integer championships from target t
)
select case when ss.user_id is null then null else jsonb_build_object(
 'player_name',coalesce(nullif(ss.player_name,''),'Jugador'),
 'level',floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,
 'xp',coalesce(pr.xp,0),
 'level_xp',coalesce(pr.xp,0)-100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer*(floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer-1)/2,
 'next_level_xp',100*floor((1+sqrt(1+8*coalesce(pr.xp,0)::numeric/100))/2)::integer,
 'total_games',coalesce(pr.total_games,ss.total_games),'total_baskets',coalesce(pr.total_baskets,ss.total_baskets),
 'total_shots',coalesce(pr.total_shots,ss.total_shots),'best_streak',coalesce(pr.best_streak,ss.best_streak),
 'best_score',ss.best_score,'division',d.division,'badge_count',coalesce(bd.badge_count,0),
 'badges',coalesce(bd.badges,'[]'::jsonb),'championships',t.championships,'last_played',ss.last_played
) end from score_stats ss left join progress pr on pr.user_id=ss.user_id
left join badge_data bd on bd.user_id=ss.user_id left join division d on d.user_id=ss.user_id left join trophies t on t.user_id=ss.user_id;
$$;
revoke all on function public.basketball_public_player_profile(text) from public;
grant execute on function public.basketball_public_player_profile(text) to anon,authenticated;
