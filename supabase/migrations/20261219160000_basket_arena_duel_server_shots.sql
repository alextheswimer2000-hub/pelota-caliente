-- Duelos Basket Arena con tiros validados por servidor (como la partida normal:
-- basketball_shots + basketball_register_shot + derivación en basketball_finish_run).
--
-- Transición compatible con clientes en caché (service worker / pestañas viejas):
--   1. Si hay tiros registrados en servidor, el resultado se DERIVA de ellos y se
--      ignoran p_score/p_shots/p_best_streak del cliente.
--   2. Si no hay tiros y el cliente reclama 0/0, se acepta siempre (no hay nada
--      que falsificar; un duelo sin lanzar es legítimo).
--   3. Si no hay tiros y reclama puntos, se acepta solo durante la gracia
--      (clientes viejos que aún no registran tiros), con el límite físico actual.
--      Tras basketball_duel_shot_enforcement.enforce_from se rechaza.
-- La fecha vive en una tabla para poder ampliar la gracia sin redesplegar SQL.

create table if not exists public.basketball_duel_shots (
  match_id uuid not null references public.basketball_duel_matches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seq integer not null check (seq > 0),
  made boolean not null default false,
  registered_at timestamptz not null default now(),
  confirmed_at timestamptz,
  primary key (match_id, user_id, seq)
);
alter table public.basketball_duel_shots enable row level security;
revoke all on public.basketball_duel_shots from anon, authenticated;

create table if not exists public.basketball_duel_shot_enforcement (
  id boolean primary key default true check (id),
  enforce_from timestamptz not null
);
alter table public.basketball_duel_shot_enforcement enable row level security;
revoke all on public.basketball_duel_shot_enforcement from anon, authenticated;
insert into public.basketball_duel_shot_enforcement (id, enforce_from)
values (true, timestamptz '2026-12-26 00:00:00+01:00')
on conflict (id) do nothing;

-- Registro de tiro de duelo: espejo de basketball_register_shot (secuencia
-- consecutiva, ritmo mínimo 1,0 s, canasta solo como confirmación en 6 s),
-- anclado a start_at/duration_seconds del duelo en vez de a una run.
create or replace function public.basketball_duel_register_shot(p_match_id uuid, p_seq integer, p_made boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_max integer;
  v_last timestamptz;
  v_existing public.basketball_duel_shots%rowtype;
begin
  if v_uid is null then raise exception 'Inicia sesión para jugar.'; end if;
  if p_seq is null or p_seq <= 0 or p_seq > 200 then raise exception 'Secuencia de tiro no válida.'; end if;
  select * into v_m from public.basketball_duel_matches
  where id = p_match_id and v_uid in (player_one, player_two) for update;
  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status <> 'playing' or v_m.start_at is null then
    raise exception 'El duelo no está en juego.';
  end if;
  if now() < v_m.start_at then raise exception 'El duelo todavía no ha comenzado.'; end if;
  if now() > v_m.start_at + make_interval(secs => v_m.duration_seconds + 15) then
    raise exception 'El duelo ha caducado.';
  end if;
  if exists (select 1 from public.basketball_duel_results
             where match_id = p_match_id and user_id = v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;
  select coalesce(max(seq), 0), max(registered_at) into v_max, v_last
    from public.basketball_duel_shots where match_id = p_match_id and user_id = v_uid;
  select * into v_existing from public.basketball_duel_shots
   where match_id = p_match_id and user_id = v_uid and seq = p_seq;
  if found then
    -- Confirmación de canasta: solo sobre un tiro ya registrado, una vez y a tiempo.
    if not p_made then raise exception 'Tiro ya registrado.'; end if;
    if v_existing.made then raise exception 'Canasta ya confirmada.'; end if;
    if now() - v_existing.registered_at > interval '6 seconds' then
      raise exception 'Confirmación de canasta fuera de tiempo.';
    end if;
    update public.basketball_duel_shots set made = true, confirmed_at = now()
     where match_id = p_match_id and user_id = v_uid and seq = p_seq;
    return;
  end if;
  -- Tiro nuevo: secuencia consecutiva obligatoria y ritmo mínimo siempre.
  if p_made then raise exception 'No se puede confirmar una canasta sin registrar el tiro.'; end if;
  if p_seq <> v_max + 1 then raise exception 'Secuencia de tiros no consecutiva.'; end if;
  if v_last is not null and now() - v_last < interval '1.0 seconds' then
    raise exception 'Ritmo de tiros no válido.';
  end if;
  if now() - v_m.start_at < make_interval(secs => (p_seq - 1) * 1.0) then
    raise exception 'Ritmo de tiros no válido.';
  end if;
  insert into public.basketball_duel_shots(match_id, user_id, seq, made)
  values (p_match_id, v_uid, p_seq, false);
end;
$$;
revoke all on function public.basketball_duel_register_shot(uuid, integer, boolean) from public, anon;
grant execute on function public.basketball_duel_register_shot(uuid, integer, boolean) to authenticated;

-- submit_result: idéntica a la de producción (ELO, límite físico 1,30 s/tiro)
-- salvo la derivación desde basketball_duel_shots y la gracia de transición.
create or replace function public.basketball_duel_submit_result(p_match_id uuid, p_score integer, p_shots integer, p_best_streak integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_m public.basketball_duel_matches%rowtype;
  v_count integer;
  v_a integer;
  v_b integer;
  v_winner uuid;
  v_rating_a integer;
  v_rating_b integer;
  v_delta_a integer;
  v_delta_b integer;
  v_actual numeric;
  v_expected numeric;
  v_outcome_a text;
  v_outcome_b text;
  v_elapsed numeric;
  v_max_shots integer;
  v_server_validated boolean := false;
  v_enforce_from timestamptz;
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  select * into v_m
  from public.basketball_duel_matches
  where id = p_match_id and v_uid in (player_one, player_two)
  for update;

  if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
  if v_m.status not in ('playing', 'completed') or v_m.start_at is null then
    raise exception 'El duelo todavía no ha comenzado.';
  end if;
  if clock_timestamp() < v_m.start_at + make_interval(secs => v_m.duration_seconds - 3) then
    raise exception 'El tiempo de juego todavía no ha terminado.';
  end if;

  if exists (select 1 from public.basketball_duel_shots
             where match_id = p_match_id and user_id = v_uid) then
    -- Autoritativo: mandan los tiros registrados, no el navegador.
    select count(*)::integer, count(*) filter (where made)::integer
      into p_shots, p_score
      from public.basketball_duel_shots
     where match_id = p_match_id and user_id = v_uid;
    select coalesce(max(streak_len), 0)::integer into p_best_streak from (
      select count(*) as streak_len from (
        select seq, made, seq - row_number() over (order by seq) as grp
          from public.basketball_duel_shots
         where match_id = p_match_id and user_id = v_uid and made
      ) s group by grp
    ) t;
    v_server_validated := true;
  elsif coalesce(p_score, -1) = 0 and coalesce(p_shots, -1) = 0 then
    -- Sin tiros y sin reclamar puntos: legítimo en cualquier cliente.
    p_best_streak := 0;
    v_server_validated := true;
  else
    -- Cliente en caché sin registro de tiros: solo durante la gracia.
    -- Un duelo empezado antes del corte puede cerrarse hasta 2 h después.
    select enforce_from into v_enforce_from
      from public.basketball_duel_shot_enforcement where id;
    if v_enforce_from is not null
       and clock_timestamp() >= v_enforce_from
       and not (v_m.start_at < v_enforce_from
                and clock_timestamp() < v_enforce_from + interval '2 hours') then
      raise exception 'Duelo sin tiros registrados en el servidor. Actualiza la página y vuelve a jugar el duelo.';
    end if;
  end if;

  if p_score is null or p_shots is null or p_best_streak is null
     or p_score < 0 or p_shots < p_score or p_best_streak < 0 or p_best_streak > p_score then
    raise exception 'Resultado no válido.';
  end if;

  v_elapsed := least(
    v_m.duration_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_m.start_at)))
  );
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;
  if p_shots > v_max_shots then
    raise exception 'Resultado no válido: número de tiros incompatible con la duración del duelo.';
  end if;

  if exists (select 1 from public.basketball_duel_results where match_id = p_match_id and user_id = v_uid) then
    raise exception 'Ya has enviado tu resultado.';
  end if;

  insert into public.basketball_duel_results(match_id, user_id, score, shots, best_streak)
  values (p_match_id, v_uid, p_score, p_shots, p_best_streak);

  select count(*) into v_count from public.basketball_duel_results where match_id = p_match_id;
  if v_count = 2 then
    select score into v_a from public.basketball_duel_results where match_id = p_match_id and user_id = v_m.player_one;
    select score into v_b from public.basketball_duel_results where match_id = p_match_id and user_id = v_m.player_two;
    v_winner := case when v_a > v_b then v_m.player_one when v_b > v_a then v_m.player_two else null end;

    insert into public.basketball_duel_ratings(user_id)
    values (v_m.player_one), (v_m.player_two)
    on conflict (user_id) do nothing;
    perform 1 from public.basketball_duel_ratings
    where user_id in (v_m.player_one, v_m.player_two)
    order by user_id for update;

    select rating into v_rating_a from public.basketball_duel_ratings where user_id = v_m.player_one;
    select rating into v_rating_b from public.basketball_duel_ratings where user_id = v_m.player_two;
    v_actual := case when v_a > v_b then 1 when v_a = v_b then 0.5 else 0 end;
    v_expected := 1 / (1 + power(10::numeric, (v_rating_b - v_rating_a)::numeric / 400));
    v_delta_a := round(32 * (v_actual - v_expected))::integer;
    v_delta_b := -v_delta_a;
    v_outcome_a := case when v_a > v_b then 'win' when v_a < v_b then 'loss' else 'draw' end;
    v_outcome_b := case when v_b > v_a then 'win' when v_b < v_a then 'loss' else 'draw' end;

    update public.basketball_duel_ratings
    set rating = greatest(100, rating + v_delta_a),
        peak_rating = greatest(peak_rating, rating + v_delta_a),
        games = games + 1,
        wins = wins + (case when v_outcome_a = 'win' then 1 else 0 end),
        losses = losses + (case when v_outcome_a = 'loss' then 1 else 0 end),
        draws = draws + (case when v_outcome_a = 'draw' then 1 else 0 end),
        updated_at = now()
    where user_id = v_m.player_one;

    update public.basketball_duel_ratings
    set rating = greatest(100, rating + v_delta_b),
        peak_rating = greatest(peak_rating, rating + v_delta_b),
        games = games + 1,
        wins = wins + (case when v_outcome_b = 'win' then 1 else 0 end),
        losses = losses + (case when v_outcome_b = 'loss' then 1 else 0 end),
        draws = draws + (case when v_outcome_b = 'draw' then 1 else 0 end),
        updated_at = now()
    where user_id = v_m.player_two;

    insert into public.basketball_duel_rating_history(
      match_id, user_id, rating_before, rating_after, rating_delta, opponent_rating_before, outcome
    )
    values
      (p_match_id, v_m.player_one, v_rating_a, greatest(100, v_rating_a + v_delta_a), greatest(100, v_rating_a + v_delta_a) - v_rating_a, v_rating_b, v_outcome_a),
      (p_match_id, v_m.player_two, v_rating_b, greatest(100, v_rating_b + v_delta_b), greatest(100, v_rating_b + v_delta_b) - v_rating_b, v_rating_a, v_outcome_b);

    update public.basketball_duel_matches set status = 'completed' where id = p_match_id;
    return jsonb_build_object(
      'submitted', true, 'completed', true, 'my_score', p_score,
      'my_shots', p_shots, 'my_best_streak', p_best_streak,
      'server_validated', v_server_validated,
      'player_one_score', v_a, 'player_two_score', v_b,
      'winner_id', v_winner, 'draw', v_winner is null, 'rating_updated', true,
      'my_rating', case when v_uid = v_m.player_one then greatest(100, v_rating_a + v_delta_a) else greatest(100, v_rating_b + v_delta_b) end,
      'my_rating_delta', case when v_uid = v_m.player_one then greatest(100, v_rating_a + v_delta_a) - v_rating_a else greatest(100, v_rating_b + v_delta_b) - v_rating_b end
    );
  end if;
  return jsonb_build_object('submitted', true, 'completed', false, 'waiting_for_opponent', true,
                            'my_score', p_score, 'my_shots', p_shots,
                            'my_best_streak', p_best_streak,
                            'server_validated', v_server_validated);
end;
$$;
revoke all on function public.basketball_duel_submit_result(uuid, integer, integer, integer) from public, anon;
grant execute on function public.basketball_duel_submit_result(uuid, integer, integer, integer) to authenticated;
