alter table public.user_point_earnings
  drop constraint if exists user_point_earnings_source_check;
alter table public.user_point_earnings
  add constraint user_point_earnings_source_check
  check (source in ('active_time','daily_login','weekly_streak','daily_roulette','basketball_daily_challenge'));

create or replace function public.basketball_claim_daily(p_challenge_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_start timestamptz;
  v_end timestamptz;
  v_reward integer;
  v_qualified boolean := false;
  v_coins integer;
  v_secret_unlocked boolean := false;
  v_claim_count integer := 0;
  v_community_points integer := 3;
  v_wallet public.user_point_wallets%rowtype;
begin
  if v_user is null then raise exception 'Inicia sesión para reclamar recompensas.'; end if;
  if p_challenge_id not in ('scorer','volume','sniper','streak') then raise exception 'Reto no válido.'; end if;
  v_start := v_today::timestamp at time zone 'Europe/Madrid';
  v_end := (v_today + 1)::timestamp at time zone 'Europe/Madrid';
  v_reward := case p_challenge_id when 'scorer' then 20 when 'volume' then 25 when 'sniper' then 30 else 35 end;
  if p_challenge_id = 'scorer' then
    select exists(select 1 from public.basketball_scores s where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end and s.score>=8) into v_qualified;
  elsif p_challenge_id = 'volume' then
    select coalesce(sum(s.made),0)>=15 from public.basketball_scores s where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end into v_qualified;
  elsif p_challenge_id = 'sniper' then
    select exists(select 1 from public.basketball_scores s where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end and s.shots>=5 and s.made*100>=s.shots*60) into v_qualified;
  elsif p_challenge_id = 'streak' then
    select exists(select 1 from public.basketball_scores s where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end and s.best_streak>=6) into v_qualified;
  end if;
  if not v_qualified then raise exception 'Todavía no has completado este reto.'; end if;

  insert into public.basketball_daily_claims(user_id,challenge_date,challenge_id,reward)
  values(v_user,v_today,p_challenge_id,v_reward)
  on conflict(user_id,challenge_date,challenge_id) do nothing;
  if not found then raise exception 'Este reto ya está reclamado hoy.'; end if;

  select count(*) into v_claim_count from public.basketball_daily_claims
  where user_id=v_user and challenge_date=v_today;
  if v_claim_count >= 4 then
    update public.basketball_profiles
      set owned_balls = case when 'dailyperfect'=any(owned_balls) then owned_balls else array_append(owned_balls,'dailyperfect') end,
          updated_at=now()
      where user_id=v_user;
    v_secret_unlocked := true;
  end if;

  update public.basketball_profiles set coins=coins+v_reward,updated_at=now()
    where user_id=v_user returning coins into v_coins;

  insert into public.user_point_wallets(user_id,daily_date)
  values(v_user,v_today) on conflict(user_id) do nothing;
  update public.user_point_wallets
    set points=points+v_community_points,
        daily_date=v_today,
        daily_points=case when daily_date<>v_today then 0 else daily_points end,
        updated_at=now()
    where user_id=v_user returning * into v_wallet;

  insert into public.user_point_earnings(user_id,points,source,earned_at)
  values(v_user,v_community_points,'basketball_daily_challenge',now());

  return jsonb_build_object('challenge_id',p_challenge_id,'reward',v_reward,'coins_total',v_coins,
    'challenge_date',v_today,'secret_ball_unlocked',v_secret_unlocked,
    'community_points_awarded',v_community_points,'community_points_total',v_wallet.points);
end;
$function$;