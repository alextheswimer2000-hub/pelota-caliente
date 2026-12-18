-- Secret challenge rewards for Basket Arena.
create or replace function public.basketball_award_milestone_balls()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_made integer := greatest(coalesce(new.score, 0), 0);
begin
  if old.completed_at is null and new.completed_at is not null and v_made > 0 then
    if auth.uid() is distinct from new.user_id then raise exception 'No se puede actualizar el progreso de otro jugador.'; end if;
    update public.basketball_profiles p
    set total_baskets = p.total_baskets + v_made,
        owned_balls = array(
          select distinct ball_id from unnest(
            p.owned_balls
            || case when p.total_baskets + v_made >= 25 then array['ice']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 75 then array['electric']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 150 then array['carbon']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 300 then array['diamond']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 500 then array['christmas']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 700 then array['champions']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 900 then array['nba']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 1200 then array['halloween']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 1500 then array['legend']::text[] else array[]::text[] end
            || case when new.shots >= 10 and new.score::numeric / new.shots >= 0.80 then array['sniper']::text[] else array[]::text[] end
            || case when exists (
              select 1 from public.basketball_scores s
              where s.user_id = new.user_id
                and s.created_at >= (now() at time zone 'Europe/Madrid')::date::timestamp at time zone 'Europe/Madrid'
                and s.created_at < ((now() at time zone 'Europe/Madrid')::date + 1)::timestamp at time zone 'Europe/Madrid'
                and s.best_streak >= 12
            ) then array['streakmaster']::text[] else array[]::text[] end
          ) as earned(ball_id) where ball_id is not null order by ball_id
        ), updated_at = now()
    where p.user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.basketball_award_milestone_balls() from public, anon, authenticated;

create or replace function public.basketball_claim_daily(p_challenge_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_start timestamptz; v_end timestamptz; v_reward integer;
  v_qualified boolean := false; v_coins integer;
  v_secret_unlocked boolean := false; v_claim_count integer := 0;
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
  else
    select exists(select 1 from public.basketball_scores s where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end and s.best_streak>=6) into v_qualified;
  end if;
  if not v_qualified then raise exception 'Todavía no has completado este reto.'; end if;
  insert into public.basketball_daily_claims(user_id,challenge_date,challenge_id,reward)
  values(v_user,v_today,p_challenge_id,v_reward)
  on conflict(user_id,challenge_date,challenge_id) do nothing;
  if not found then raise exception 'Este reto ya está reclamado hoy.'; end if;
  select count(*) into v_claim_count from public.basketball_daily_claims where user_id=v_user and challenge_date=v_today;
  if v_claim_count >= 4 then
    update public.basketball_profiles
    set owned_balls=case when 'dailyperfect'=any(owned_balls) then owned_balls else array_append(owned_balls,'dailyperfect') end,updated_at=now()
    where user_id=v_user;
    v_secret_unlocked := true;
  end if;
  update public.basketball_profiles set coins=coins+v_reward,updated_at=now() where user_id=v_user returning coins into v_coins;
  return jsonb_build_object('challenge_id',p_challenge_id,'reward',v_reward,'coins_total',v_coins,'challenge_date',v_today,'secret_ball_unlocked',v_secret_unlocked);
end;
$$;
revoke all on function public.basketball_claim_daily(text) from public, anon;
grant execute on function public.basketball_claim_daily(text) to authenticated;
