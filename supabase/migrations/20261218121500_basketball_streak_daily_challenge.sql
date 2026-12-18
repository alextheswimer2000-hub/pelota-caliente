alter table public.basketball_scores
  add column if not exists best_streak integer not null default 0
  check (best_streak >= 0);

create or replace function public.basketball_finish_run(
  p_run_id uuid, p_player_name text, p_made integer, p_shots integer, p_best_streak integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_run public.basketball_runs%rowtype;
  v_target integer;
  v_bonus integer;
  v_precision_bonus integer := 0;
  v_streak_bonus integer := 0;
  v_award integer;
  v_clear boolean;
  v_next text;
  v_coins integer;
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v_run from public.basketball_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'Esta partida ya se ha contabilizado.'; end if;
  if clock_timestamp() < v_run.started_at + make_interval(secs => v_run.mode_seconds - 4) then raise exception 'La partida todavía no ha terminado.'; end if;
  if p_made < 0 or p_shots < p_made or p_shots > v_run.mode_seconds * 2 + 5 or p_best_streak < 0 or p_best_streak > p_made then raise exception 'Resultado no válido.'; end if;
  v_target := (case v_run.difficulty when 'easy' then 5 when 'medium' then 8 else 11 end) * (v_run.mode_seconds / 30);
  v_clear := p_made >= v_target;
  v_bonus := case when not v_clear then 0 when v_run.difficulty='easy' then 12 when v_run.difficulty='medium' then 24 else 40 end;
  v_precision_bonus := case when p_shots >= 5 and p_made::numeric / p_shots >= 0.60 then 10 else 0 end;
  v_streak_bonus := case when p_best_streak >= 6 then 20 when p_best_streak >= 4 then 10 else 0 end;
  v_award := p_made * 2 + v_bonus + v_precision_bonus + v_streak_bonus;
  v_next := case when v_clear and v_run.difficulty='easy' then 'medium' when v_clear and v_run.difficulty='medium' then 'hard' else v_run.difficulty end;
  update public.basketball_profiles set coins=coins+v_award,
    unlocked_difficulty=case when (case v_next when 'easy' then 1 when 'medium' then 2 else 3 end) > (case unlocked_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end) then v_next else unlocked_difficulty end,
    updated_at=now() where user_id=v_user returning coins into v_coins;
  insert into public.basketball_scores(user_id,player_name,mode_seconds,difficulty,score,shots,made,best_streak)
  values(v_user,left(coalesce(nullif(trim(p_player_name),''),'Jugador'),24),v_run.mode_seconds,v_run.difficulty,p_made,p_shots,p_made,p_best_streak);
  update public.basketball_runs set completed_at=now(),score=p_made,shots=p_shots,coins_awarded=v_award,stage_cleared=v_clear where id=p_run_id;
  return jsonb_build_object('score',p_made,'target',v_target,'cleared',v_clear,'coins_awarded',v_award,'coins_total',v_coins,'unlocked_difficulty',v_next,'precision_bonus',v_precision_bonus,'streak_bonus',v_streak_bonus,'best_streak',p_best_streak);
end;
$$;
revoke all on function public.basketball_finish_run(uuid,text,integer,integer,integer) from public, anon;
grant execute on function public.basketball_finish_run(uuid,text,integer,integer,integer) to authenticated;

create or replace function public.basketball_daily_status()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_start timestamptz;
  v_end timestamptz;
  v_best integer := 0;
  v_total integer := 0;
  v_sniper boolean := false;
  v_streak integer := 0;
  v_claimed jsonb := '[]'::jsonb;
begin
  if v_user is null then raise exception 'Inicia sesión para consultar los retos diarios.'; end if;
  v_start := v_today::timestamp at time zone 'Europe/Madrid';
  v_end := (v_today + 1)::timestamp at time zone 'Europe/Madrid';
  select coalesce(max(s.score),0),coalesce(sum(s.made),0),coalesce(bool_or(s.shots>=5 and s.made*100>=s.shots*60),false),coalesce(max(s.best_streak),0)
  into v_best,v_total,v_sniper,v_streak from public.basketball_scores s
  where s.user_id=v_user and s.created_at>=v_start and s.created_at<v_end;
  select coalesce(jsonb_agg(c.challenge_id),'[]'::jsonb) into v_claimed from public.basketball_daily_claims c where c.user_id=v_user and c.challenge_date=v_today;
  return jsonb_build_object('challenge_date',v_today,'best_score',v_best,'total_made',v_total,'sniper',v_sniper,'best_streak',v_streak,'claimed',v_claimed);
end;
$$;

create or replace function public.basketball_claim_daily(p_challenge_id text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_start timestamptz;
  v_end timestamptz;
  v_reward integer;
  v_qualified boolean := false;
  v_coins integer;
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
  insert into public.basketball_daily_claims(user_id,challenge_date,challenge_id,reward) values(v_user,v_today,p_challenge_id,v_reward) on conflict(user_id,challenge_date,challenge_id) do nothing;
  if not found then raise exception 'Este reto ya está reclamado hoy.'; end if;
  update public.basketball_profiles set coins=coins+v_reward,updated_at=now() where user_id=v_user returning coins into v_coins;
  return jsonb_build_object('challenge_id',p_challenge_id,'reward',v_reward,'coins_total',v_coins,'challenge_date',v_today);
end;
$$;
revoke all on function public.basketball_daily_status() from public, anon;
revoke all on function public.basketball_claim_daily(text) from public, anon;
grant execute on function public.basketball_daily_status() to authenticated;
grant execute on function public.basketball_claim_daily(text) to authenticated;