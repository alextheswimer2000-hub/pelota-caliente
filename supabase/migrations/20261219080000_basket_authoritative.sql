-- Basket Arena autoritativo (auditoría GPT 2026-12-19)
create or replace function public.basketball_register_shot(p_run_id uuid, p_seq integer, p_made boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_run public.basketball_runs%rowtype;
  v_max integer; v_last timestamptz; v_existing public.basketball_shots%rowtype;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar.'; end if;
  if p_seq is null or p_seq <= 0 or p_seq > 200 then raise exception 'Secuencia de tiro no válida.'; end if;
  select * into v_run from public.basketball_runs where id = p_run_id and user_id = v_user for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'La partida ya ha terminado.'; end if;
  if now() > v_run.started_at + make_interval(secs => v_run.mode_seconds + 15) then
    raise exception 'La partida ha caducado.'; end if;
  select coalesce(max(seq),0), max(registered_at) into v_max, v_last
    from public.basketball_shots where run_id = p_run_id;
  select * into v_existing from public.basketball_shots where run_id = p_run_id and seq = p_seq;
  if found then
    -- Confirmación de canasta: solo sobre un tiro ya registrado, una vez y a tiempo.
    if not p_made then raise exception 'Tiro ya registrado.'; end if;
    if v_existing.made then raise exception 'Canasta ya confirmada.'; end if;
    if now() - v_existing.registered_at > interval '6 seconds' then
      raise exception 'Confirmación de canasta fuera de tiempo.'; end if;
    update public.basketball_shots set made = true, confirmed_at = now()
     where run_id = p_run_id and seq = p_seq;
    return;
  end if;
  -- Tiro nuevo: secuencia consecutiva obligatoria y ritmo mínimo siempre.
  if p_made then raise exception 'No se puede confirmar una canasta sin registrar el tiro.'; end if;
  if p_seq <> v_max + 1 then raise exception 'Secuencia de tiros no consecutiva.'; end if;
  if v_last is not null and now() - v_last < interval '1.0 seconds' then
    raise exception 'Ritmo de tiros no válido.'; end if;
  if now() - v_run.started_at < make_interval(secs => (p_seq - 1) * 1.0) then
    raise exception 'Ritmo de tiros no válido.'; end if;
  insert into public.basketball_shots(run_id, seq, made) values (p_run_id, p_seq, false);
end; $$;
revoke all on function public.basketball_register_shot(uuid, integer, boolean) from public, anon;
grant execute on function public.basketball_register_shot(uuid, integer, boolean) to authenticated;

-- finish_run: rechaza cierres sin tiros y deriva todo del servidor.
CREATE OR REPLACE FUNCTION public.basketball_finish_run(p_run_id uuid, p_player_name text, p_made integer, p_shots integer, p_best_streak integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_elapsed numeric;
  v_max_shots integer;
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v_run
  from public.basketball_runs
  where id=p_run_id and user_id=v_user
  for update;

  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then
    raise exception 'Esta partida ya se ha contabilizado.';
  end if;
  if clock_timestamp() < v_run.started_at + make_interval(secs => v_run.mode_seconds - 4) then
    raise exception 'La partida todavía no ha terminado.';
  end if;

  v_elapsed := least(
    v_run.mode_seconds::numeric,
    greatest(0::numeric, extract(epoch from (clock_timestamp() - v_run.started_at)))
  );
  -- El motor solo permite un balón activo. La física del tiro impone un ciclo mínimo
  -- aproximado de 1,39 s; usamos 1,30 s para dejar margen a variaciones de frame.
  v_max_shots := floor(v_elapsed / 1.30)::integer + 1;

  -- Autoritativo: sin secuencia de tiros registrada no hay resultado válido.
  if not exists (select 1 from public.basketball_shots where run_id = p_run_id) then
    raise exception 'Partida sin tiros registrados en el servidor.';
  end if;
  if exists (select 1 from public.basketball_shots where run_id = p_run_id) then
    select count(*)::integer, count(*) filter (where made)::integer
      into p_shots, p_made
      from public.basketball_shots where run_id = p_run_id;
    select coalesce(max(streak_len),0)::integer into p_best_streak from (
      select count(*) as streak_len from (
        select seq, made, seq - row_number() over (order by seq) as grp
          from public.basketball_shots where run_id = p_run_id and made
      ) s group by grp
    ) t;
  end if;

  if p_made is null or p_shots is null or p_best_streak is null
     or p_made < 0 or p_shots < p_made
     or p_shots > v_max_shots
     or p_best_streak < 0 or p_best_streak > p_made then
    raise exception 'Resultado no válido: número de tiros o canastas incompatible con la duración.';
  end if;

  v_target := (case v_run.difficulty when 'easy' then 5 when 'medium' then 8 else 11 end) * (v_run.mode_seconds / 30);
  v_clear := p_made >= v_target;
  v_bonus := case when not v_clear then 0 when v_run.difficulty='easy' then 12 when v_run.difficulty='medium' then 24 else 40 end;
  v_precision_bonus := case when p_shots >= 5 and p_made::numeric / p_shots >= 0.60 then 10 else 0 end;
  v_streak_bonus := case when p_best_streak >= 6 then 20 when p_best_streak >= 4 then 10 else 0 end;
  v_award := p_made * 2 + v_bonus + v_precision_bonus + v_streak_bonus;
  v_next := case
    when v_clear and v_run.difficulty='easy' then 'medium'
    when v_clear and v_run.difficulty='medium' then 'hard'
    else v_run.difficulty end;

  update public.basketball_profiles
    set coins=coins+v_award,
        unlocked_difficulty=case
          when (case v_next when 'easy' then 1 when 'medium' then 2 else 3 end) >
               (case unlocked_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end)
          then v_next else unlocked_difficulty end,
        updated_at=now()
    where user_id=v_user returning coins into v_coins;

  insert into public.basketball_scores(user_id,player_name,mode_seconds,difficulty,score,shots,made,best_streak)
  values(v_user,left(coalesce(nullif(trim(p_player_name),''),'Jugador'),24),v_run.mode_seconds,v_run.difficulty,p_made,p_shots,p_made,p_best_streak);

  update public.basketball_runs set completed_at=now(),score=p_made,shots=p_shots,
    coins_awarded=v_award,stage_cleared=v_clear where id=p_run_id;

  return jsonb_build_object('score',p_made,'target',v_target,'cleared',v_clear,
    'coins_awarded',v_award,'coins_total',v_coins,'unlocked_difficulty',v_next,
    'precision_bonus',v_precision_bonus,'streak_bonus',v_streak_bonus,'best_streak',p_best_streak);
end;
$function$;
