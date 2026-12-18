-- Registro verificable de puntos de comunidad y progreso semanal.
-- El monedero existente sigue siendo la única fuente del saldo total.
create table if not exists public.user_point_earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null check (points > 0 and points <= 20),
  source text not null default 'active_time' check (source = 'active_time'),
  earned_at timestamptz not null default now()
);

create index if not exists user_point_earnings_user_earned_idx
  on public.user_point_earnings (user_id, earned_at desc);

alter table public.user_point_earnings enable row level security;
revoke all on table public.user_point_earnings from public, anon, authenticated;
grant select on table public.user_point_earnings to authenticated;

drop policy if exists "Users read own point earnings" on public.user_point_earnings;
create policy "Users read own point earnings"
  on public.user_point_earnings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.heartbeat_user_points()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := auth.uid();
  v_wallet public.user_point_wallets%rowtype;
  v_now timestamptz := now();
  v_today date := timezone('Europe/Madrid', now())::date;
  v_week_start timestamptz := date_trunc('week', timezone('Europe/Madrid', now())) at time zone 'Europe/Madrid';
  v_elapsed integer := 0;
  v_awarded integer := 0;
  v_weekly_points integer := 0;
begin
  if v_user is null then
    raise exception 'Inicia sesión para acumular puntos.';
  end if;

  insert into public.user_point_wallets(user_id, daily_date)
  values (v_user, v_today)
  on conflict (user_id) do nothing;

  select * into v_wallet
  from public.user_point_wallets
  where user_id = v_user
  for update;

  if v_wallet.daily_date <> v_today then
    update public.user_point_wallets
    set daily_date = v_today, daily_points = 0
    where user_id = v_user;
    v_wallet.daily_date := v_today;
    v_wallet.daily_points := 0;
  end if;

  if v_wallet.last_heartbeat_at is not null then
    v_elapsed := greatest(
      0,
      least(90, floor(extract(epoch from (v_now - v_wallet.last_heartbeat_at)))::integer)
    );
    if extract(epoch from (v_now - v_wallet.last_heartbeat_at)) > 120 then
      v_elapsed := 0;
    end if;
  end if;

  v_wallet.activity_seconds := v_wallet.activity_seconds + v_elapsed;

  while v_wallet.activity_seconds >= 900 and v_wallet.daily_points < 20 loop
    v_wallet.activity_seconds := v_wallet.activity_seconds - 900;
    v_wallet.points := v_wallet.points + 1;
    v_wallet.daily_points := v_wallet.daily_points + 1;
    v_awarded := v_awarded + 1;
  end loop;

  if v_wallet.daily_points >= 20 then
    v_wallet.activity_seconds := 0;
  end if;

  update public.user_point_wallets
  set points = v_wallet.points,
      activity_seconds = v_wallet.activity_seconds,
      daily_points = v_wallet.daily_points,
      last_heartbeat_at = v_now,
      updated_at = v_now
  where user_id = v_user;

  -- Un único registro por heartbeat; el campo points permite agrupar si se ganan varios.
  if v_awarded > 0 then
    insert into public.user_point_earnings(user_id, points, source, earned_at)
    values (v_user, v_awarded, 'active_time', v_now);
  end if;

  select coalesce(sum(points), 0)::integer
  into v_weekly_points
  from public.user_point_earnings
  where user_id = v_user
    and earned_at >= v_week_start;

  return jsonb_build_object(
    'points', v_wallet.points,
    'awarded', v_awarded,
    'daily_points', v_wallet.daily_points,
    'daily_limit', 20,
    'activity_seconds', v_wallet.activity_seconds,
    'seconds_to_next_point', 900 - v_wallet.activity_seconds,
    'weekly_points', v_weekly_points,
    'weekly_goal', 50
  );
end;
$function$;

revoke all on function public.heartbeat_user_points() from public, anon;
grant execute on function public.heartbeat_user_points() to authenticated, service_role;
