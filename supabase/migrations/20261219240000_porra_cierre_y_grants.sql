-- Porra: cierre completo en servidor y grants mínimos del ranking.
-- Revisado en producción 2026-12-19: porra_submit solo rechazaba
-- FINISHED, así que un partido CANCELLED/POSTPONED/ABANDONED/AWARDED
-- con hora futura aceptaba pronósticos que el cliente ya ocultaba.
-- Y porra_ranking(date) conservaba EXECUTE para PUBLIC además de
-- anon/authenticated. Idempotente; no cambia datos ni resultados.

create or replace function public.porra_submit(
  p_match_id text, p_competition text, p_home text, p_away text,
  p_kickoff timestamptz, p_home_goals integer, p_away_goals integer)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_user uuid := auth.uid();
  v_match public.porra_matches%rowtype;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar a la porra.'; end if;
  if p_home_goals is null or p_away_goals is null
     or p_home_goals not between 0 and 15 or p_away_goals not between 0 and 15 then
    raise exception 'Pronóstico no válido.';
  end if;
  if p_match_id is null or length(p_match_id) > 64 then
    raise exception 'Partido no válido.';
  end if;
  select * into v_match from public.porra_matches where match_id = p_match_id;
  if not found then
    raise exception 'Ese partido aún no está en la porra. Recarga la página.';
  end if;
  -- Competición, equipos y cierre los pone el servidor; los parámetros
  -- de compatibilidad del cliente se ignoran como hasta ahora.
  if v_match.kickoff <= now()
     or upper(coalesce(v_match.status, '')) in
        ('FINISHED','CANCELLED','POSTPONED','ABANDONED','AWARDED','SUSPENDED') then
    raise exception 'La porra de ese partido ya está cerrada.';
  end if;
  insert into public.porra_predictions(user_id, match_id, home_goals, away_goals)
  values (v_user, p_match_id, p_home_goals, p_away_goals)
  on conflict (user_id, match_id) do update
    set home_goals = excluded.home_goals, away_goals = excluded.away_goals,
        updated_at = now();
  return jsonb_build_object('ok', true, 'match_id', p_match_id,
    'home_goals', p_home_goals, 'away_goals', p_away_goals,
    'kickoff', v_match.kickoff);
end;
$$;

revoke all on function public.porra_ranking(date) from public;
grant execute on function public.porra_ranking(date) to anon, authenticated;

-- Rollback: recrear porra_submit sin la lista de estados (solo
-- FINISHED) y grant execute on porra_ranking(date) to public.
