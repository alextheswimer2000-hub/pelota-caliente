-- Una sola partida activa por usuario (auditoría 2026-12-18: farmeo con partidas paralelas).
-- Al empezar una partida nueva se invalidan las anteriores sin terminar del mismo usuario.
create or replace function public.basketball_start_run(p_mode_seconds smallint, p_difficulty text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_unlocked text;
  v_run uuid;
  v_rank integer;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar y guardar tu progreso.'; end if;
  if p_mode_seconds not in (30,60,90) then raise exception 'Duración no válida.'; end if;
  if p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
  insert into public.basketball_profiles(user_id) values (v_user) on conflict (user_id) do nothing;
  select unlocked_difficulty into v_unlocked from public.basketball_profiles where user_id=v_user for update;
  v_rank := case p_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end;
  if v_rank > (case v_unlocked when 'easy' then 1 when 'medium' then 2 else 3 end) then
    raise exception 'Supera el nivel anterior para desbloquear esta dificultad.';
  end if;
  delete from public.basketball_runs where user_id=v_user and completed_at is null;
  insert into public.basketball_runs(user_id,mode_seconds,difficulty)
  values(v_user,p_mode_seconds,p_difficulty) returning id into v_run;
  return v_run;
end;
$$;

create unique index if not exists basketball_runs_one_active_per_user
  on public.basketball_runs(user_id) where completed_at is null;
