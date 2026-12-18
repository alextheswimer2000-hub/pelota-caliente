create or replace function public.basketball_get_game_clock(
  p_run_id uuid default null,
  p_match_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_server_now timestamptz := clock_timestamp();
  v_started_at timestamptz;
  v_duration integer;
  v_difficulty text;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para sincronizar la partida.';
  end if;

  if (p_run_id is null) = (p_match_id is null) then
    raise exception 'Indica una única partida o duelo.';
  end if;

  if p_run_id is not null then
    select r.started_at, r.mode_seconds, r.difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_runs r
    where r.id = p_run_id
      and r.user_id = v_uid
      and r.completed_at is null;

    if not found then
      raise exception 'Partida no encontrada o ya finalizada.';
    end if;
  else
    select m.start_at, m.duration_seconds, m.difficulty
      into v_started_at, v_duration, v_difficulty
    from public.basketball_duel_matches m
    where m.id = p_match_id
      and v_uid in (m.player_one, m.player_two)
      and m.status = 'playing'
      and m.start_at is not null;

    if not found then
      raise exception 'Duelo no encontrado o todavía no iniciado.';
    end if;
  end if;

  return jsonb_build_object(
    'server_now', v_server_now,
    'start_at', v_started_at,
    'duration', v_duration,
    'difficulty', v_difficulty
  );
end;
$function$;

revoke all on function public.basketball_get_game_clock(uuid, uuid) from public, anon;
grant execute on function public.basketball_get_game_clock(uuid, uuid) to authenticated;
