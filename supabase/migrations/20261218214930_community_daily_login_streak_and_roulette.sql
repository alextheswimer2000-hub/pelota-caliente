alter table public.user_point_earnings
  drop constraint if exists user_point_earnings_points_check,
  drop constraint if exists user_point_earnings_source_check;
alter table public.user_point_earnings
  add constraint user_point_earnings_points_check check (points > 0 and points <= 50),
  add constraint user_point_earnings_source_check check (source in ('active_time','daily_login','weekly_streak','daily_roulette'));

create table if not exists public.user_community_engagement (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_checkin_date date,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  weekly_bonus_week date,
  updated_at timestamptz not null default now()
);
alter table public.user_community_engagement enable row level security;
revoke all on public.user_community_engagement from public, anon, authenticated;

create table if not exists public.user_community_daily_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_date date not null,
  login_points integer not null default 5 check (login_points >= 0),
  weekly_bonus_points integer not null default 0 check (weekly_bonus_points >= 0),
  roulette_points integer check (roulette_points is null or roulette_points >= 0),
  roulette_reward jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, claim_date)
);
alter table public.user_community_daily_claims enable row level security;
revoke all on public.user_community_daily_claims from public, anon, authenticated;

create or replace function public.claim_community_daily_rewards()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_week_start date := date_trunc('week', now() at time zone 'Europe/Madrid')::date;
  v_wallet public.user_point_wallets%rowtype;
  v_engagement public.user_community_engagement%rowtype;
  v_claim public.user_community_daily_claims%rowtype;
  v_streak integer;
  v_week_days integer;
  v_bonus integer := 0;
  v_awarded integer := 0;
begin
  if v_user is null then raise exception 'Inicia sesión para recoger tu recompensa diaria.'; end if;
  insert into public.user_point_wallets(user_id, daily_date)
  values (v_user, v_today) on conflict (user_id) do nothing;
  select * into v_wallet from public.user_point_wallets where user_id = v_user for update;
  select * into v_claim from public.user_community_daily_claims
  where user_id = v_user and claim_date = v_today for update;
  if found then
    select * into v_engagement from public.user_community_engagement where user_id = v_user;
    return jsonb_build_object(
      'already_claimed', true, 'login_points', v_claim.login_points,
      'weekly_bonus_points', v_claim.weekly_bonus_points,
      'roulette_points', v_claim.roulette_points, 'roulette_reward', v_claim.roulette_reward,
      'streak', coalesce(v_engagement.current_streak, 0),
      'weekly_days', (select count(*) from public.user_community_daily_claims where user_id=v_user and claim_date between v_week_start and v_today),
      'points', v_wallet.points, 'claim_date', v_today
    );
  end if;
  insert into public.user_community_engagement(user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_engagement from public.user_community_engagement where user_id = v_user for update;
  if v_engagement.last_checkin_date = v_today - 1 then
    v_streak := v_engagement.current_streak + 1;
  else
    v_streak := 1;
  end if;
  insert into public.user_community_daily_claims(user_id, claim_date, login_points) values (v_user, v_today, 5);
  select count(*)::integer into v_week_days from public.user_community_daily_claims
  where user_id = v_user and claim_date between v_week_start and v_today;
  if v_week_days = 7 and v_engagement.weekly_bonus_week is distinct from v_week_start then v_bonus := 25; end if;
  update public.user_community_daily_claims set weekly_bonus_points = v_bonus
  where user_id = v_user and claim_date = v_today;
  update public.user_community_engagement
  set last_checkin_date = v_today, current_streak = v_streak,
      best_streak = greatest(best_streak, v_streak),
      weekly_bonus_week = case when v_bonus > 0 then v_week_start else weekly_bonus_week end,
      updated_at = now()
  where user_id = v_user;
  v_awarded := 5 + v_bonus;
  update public.user_point_wallets set points = points + v_awarded, updated_at = now()
  where user_id = v_user returning * into v_wallet;
  insert into public.user_point_earnings(user_id, points, source, earned_at) values (v_user, 5, 'daily_login', now());
  if v_bonus > 0 then
    insert into public.user_point_earnings(user_id, points, source, earned_at) values (v_user, v_bonus, 'weekly_streak', now());
  end if;
  return jsonb_build_object(
    'already_claimed', false, 'login_points', 5, 'weekly_bonus_points', v_bonus,
    'roulette_points', null, 'roulette_reward', null, 'streak', v_streak,
    'weekly_days', v_week_days, 'points', v_wallet.points, 'claim_date', v_today, 'awarded', v_awarded
  );
end;
$function$;

create or replace function public.spin_community_daily_roulette()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_wallet public.user_point_wallets%rowtype;
  v_claim public.user_community_daily_claims%rowtype;
  v_roll integer;
  v_points integer;
  v_label text;
  v_emoji text;
begin
  if v_user is null then raise exception 'Inicia sesión para girar la ruleta.'; end if;
  perform public.claim_community_daily_rewards();
  select * into v_wallet from public.user_point_wallets where user_id = v_user for update;
  select * into v_claim from public.user_community_daily_claims
  where user_id = v_user and claim_date = v_today for update;
  if not found then raise exception 'No se ha podido preparar tu tirada diaria.'; end if;
  if v_claim.roulette_points is not null then
    return jsonb_build_object('already_spun', true, 'points_awarded', v_claim.roulette_points,
      'reward', v_claim.roulette_reward, 'points', v_wallet.points);
  end if;
  v_roll := floor(random() * 100)::integer + 1;
  if v_roll <= 35 then v_points := 2;
  elsif v_roll <= 65 then v_points := 5;
  elsif v_roll <= 83 then v_points := 10;
  elsif v_roll <= 94 then v_points := 15;
  elsif v_roll <= 99 then v_points := 25;
  else v_points := 50;
  end if;
  v_label := v_points::text || ' puntos';
  v_emoji := case v_points when 2 then '⚽' when 5 then '🥉' when 10 then '⭐' when 15 then '🔥' when 25 then '🏆' else '💎' end;
  update public.user_community_daily_claims
  set roulette_points = v_points, roulette_reward = jsonb_build_object('points', v_points, 'label', v_label, 'emoji', v_emoji)
  where user_id = v_user and claim_date = v_today;
  update public.user_point_wallets set points = points + v_points, updated_at = now()
  where user_id = v_user returning * into v_wallet;
  insert into public.user_point_earnings(user_id, points, source, earned_at) values (v_user, v_points, 'daily_roulette', now());
  return jsonb_build_object('already_spun', false, 'points_awarded', v_points,
    'reward', jsonb_build_object('points', v_points, 'label', v_label, 'emoji', v_emoji),
    'points', v_wallet.points);
end;
$function$;

revoke all on function public.claim_community_daily_rewards() from public, anon;
grant execute on function public.claim_community_daily_rewards() to authenticated, service_role;
revoke all on function public.spin_community_daily_roulette() from public, anon;
grant execute on function public.spin_community_daily_roulette() to authenticated, service_role;
