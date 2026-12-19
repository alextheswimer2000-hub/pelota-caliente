-- Auditoria juegos (Basket Arena / Fantasy / Modo Carrera), 2026-12-19.
-- Una sola migracion por tanda; reversible reponiendo las definiciones
-- anteriores de validate_fantasy_lineup (20261219180000),
-- fantasy_random_team y career_apply_fixture_club_result.
-- fantasy_random_team y career_apply_fixture_club_result vivian solo en
-- produccion (sin migracion en el repo): aqui quedan registradas con el
-- arreglo aplicado, tal cual se verificaron contra produccion.

-- 1) Fantasy: el servidor valida formacion, puestos e indices y que cada
--    futbolista juega en la posicion de su puesto. Antes bastaba un
--    update directo a fantasy_team_settings para poner 11 delanteros
--    (DEL-0..DEL-10) o un delantero de portero: la UI lo impedia, la BD no.
create or replace function public.validate_fantasy_lineup()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_count integer; v_distinct integer; v_owned integer;
  v_def integer; v_med integer; v_del integer;
begin
  if new.lineup_assignments is null or jsonb_typeof(new.lineup_assignments) <> 'object' then
    raise exception 'Alineación no válida.';
  end if;
  select case new.formation
           when '4-4-2' then 4 when '4-3-3' then 4 when '3-5-2' then 3
           when '5-3-2' then 5 when '4-2-3-1' then 4 end,
         case new.formation
           when '4-4-2' then 4 when '4-3-3' then 3 when '3-5-2' then 5
           when '5-3-2' then 3 when '4-2-3-1' then 5 end,
         case new.formation
           when '4-4-2' then 2 when '4-3-3' then 3 when '3-5-2' then 2
           when '5-3-2' then 2 when '4-2-3-1' then 1 end
    into v_def, v_med, v_del;
  if v_def is null then
    raise exception 'Formación no válida.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.lineup_assignments) k
             where k !~ '^(POR|DEF|MED|DEL)-[0-9]+$') then
    raise exception 'Alineación no válida: puesto desconocido.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.lineup_assignments) k
             where (split_part(k,'-',1) = 'POR' and split_part(k,'-',2)::integer >= 1)
                or (split_part(k,'-',1) = 'DEF' and split_part(k,'-',2)::integer >= v_def)
                or (split_part(k,'-',1) = 'MED' and split_part(k,'-',2)::integer >= v_med)
                or (split_part(k,'-',1) = 'DEL' and split_part(k,'-',2)::integer >= v_del)) then
    raise exception 'Alineación no válida: puesto fuera de la formación.';
  end if;
  select count(*), count(distinct value) into v_count, v_distinct
    from jsonb_each_text(new.lineup_assignments);
  if v_count > 11 then raise exception 'El once titular admite máximo 11 jugadores.'; end if;
  if v_distinct <> v_count then raise exception 'Un jugador no puede ocupar dos puestos.'; end if;
  if new.captain_player_id is not null and not exists (
       select 1 from jsonb_each_text(new.lineup_assignments)
        where value = new.captain_player_id::text) then
    raise exception 'El capitán debe estar en el once titular.';
  end if;
  select count(*) into v_owned from public.team_players tp
   where tp.team_id = new.team_id
     and tp.player_id::text in (select value from jsonb_each_text(new.lineup_assignments));
  if v_owned <> v_count then
    raise exception 'Todos los titulares deben pertenecer a tu plantilla.';
  end if;
  if exists (select 1 from jsonb_each_text(new.lineup_assignments) e
             join public.players p on p.id::text = e.value
             where p.position is distinct from split_part(e.key,'-',1)) then
    raise exception 'Cada titular debe jugar en la posición de su puesto.';
  end if;
  return new;
end;
$function$;

-- 2) Fantasy: equipo aleatorio con portero suplente.
CREATE OR REPLACE FUNCTION public.fantasy_random_team(p_team_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.fantasy_teams%rowtype;
  starters jsonb := '[]'::jsonb;
  bench jsonb := '[]'::jsonb;
  total numeric := 0;
  pos text; need int; r record;
  lineup jsonb := '{}'::jsonb;
  bench_assignments jsonb := '{}'::jsonb;
  captain uuid;
  attempt int;
begin
  select * into t from public.fantasy_teams where id = p_team_id and user_id = auth.uid() for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;
  if exists (select 1 from public.team_players where team_id = t.id) then
    raise exception 'El equipo aleatorio solo está disponible con la plantilla vacía';
  end if;

  for attempt in 1..25 loop
    starters := '[]'::jsonb;
    bench := '[]'::jsonb;
    total := 0;

    foreach pos in array array['POR','DEF','MED','DEL'] loop
      need := case pos when 'POR' then 1 when 'DEF' then 4 when 'MED' then 4 else 2 end;
      for r in
        select p.id, v.current_value as price from public.fantasy_player_market_values v
        join public.players p on p.id = v.player_id
        where v.competition_slug = t.competition_slug and p.position = pos
          and p.active and not coalesce(p.injured, false)
          and v.current_value > 0
        order by random() limit need
      loop
        starters := starters || jsonb_build_object('player_id', r.id, 'position', pos, 'price', r.price);
        total := total + r.price;
      end loop;
    end loop;
    if jsonb_array_length(starters) < 11 then
      raise exception 'No hay jugadores suficientes en esta competición';
    end if;

    -- Banquillo con portero suplente: 1 POR + 2 DEF + 2 MED + 2 DEL.
    -- Antes no habia POR suplente y la sustitucion automatica del portero
    -- titular era imposible en el equipo aleatorio.
    foreach pos in array array['POR','DEF','MED','DEL'] loop
      need := case pos when 'POR' then 1 when 'DEF' then 2 when 'MED' then 2 else 2 end;
      for r in
        select p.id, v.current_value as price from public.fantasy_player_market_values v
        join public.players p on p.id = v.player_id
        where v.competition_slug = t.competition_slug and p.position = pos
          and p.active and not coalesce(p.injured, false)
          and v.current_value > 0
          and p.id not in (select (x->>'player_id')::uuid from jsonb_array_elements(starters) x)
          and p.id not in (select (x->>'player_id')::uuid from jsonb_array_elements(bench) x)
        order by random() limit need
      loop
        bench := bench || jsonb_build_object('player_id', r.id, 'position', pos, 'price', r.price);
        total := total + r.price;
      end loop;
    end loop;

    if jsonb_array_length(bench) < 7 then
      for r in
        select p.id, p.position, v.current_value as price from public.fantasy_player_market_values v
        join public.players p on p.id = v.player_id
        where v.competition_slug = t.competition_slug
          and p.active and not coalesce(p.injured, false)
          and v.current_value > 0
          and p.id not in (select (x->>'player_id')::uuid from jsonb_array_elements(starters) x)
          and p.id not in (select (x->>'player_id')::uuid from jsonb_array_elements(bench) x)
        order by random() limit (7 - jsonb_array_length(bench))
      loop
        bench := bench || jsonb_build_object('player_id', r.id, 'position', r.position, 'price', r.price);
        total := total + r.price;
      end loop;
    end if;
    if jsonb_array_length(bench) < 7 then
      raise exception 'No hay jugadores suficientes en esta competición para completar el banquillo';
    end if;

    exit when total <= t.budget;
    if attempt = 25 then
      raise exception 'El equipo aleatorio de 18 supera tu presupuesto, inténtalo otra vez';
    end if;
  end loop;

  insert into public.team_players(team_id, player_id, purchase_price)
    select t.id, (x->>'player_id')::uuid, (x->>'price')::numeric
    from jsonb_array_elements(starters || bench) x;
  insert into public.fantasy_transfer_history(team_id, player_id, action, amount)
    select t.id, (x->>'player_id')::uuid, 'buy', (x->>'price')::numeric
    from jsonb_array_elements(starters || bench) x;
  update public.fantasy_teams set budget = budget - total where id = t.id;

  -- Once 4-4-2, banquillo ordenado bench-0..bench-6 y capitan: el mas caro entre MED/DEL
  select jsonb_object_agg(key, player_id) into lineup from (
    select (x->>'position') || '-' || (row_number() over (partition by x->>'position' order by (x->>'price')::numeric desc) - 1) as key,
           x->>'player_id' as player_id
    from jsonb_array_elements(starters) x) s;
  select coalesce(jsonb_object_agg('bench-' || (idx - 1), elem->>'player_id'), '{}'::jsonb)
    into bench_assignments
    from jsonb_array_elements(bench) with ordinality as b(elem, idx);
  select (x->>'player_id')::uuid into captain from jsonb_array_elements(starters) x
    where x->>'position' in ('MED','DEL') order by (x->>'price')::numeric desc limit 1;

  insert into public.fantasy_team_settings(team_id, formation, lineup_assignments, bench_assignments, captain_player_id, tactic_style, tactic_intensity, updated_at)
  values (t.id, '4-4-2', lineup, bench_assignments, captain, 'balanced', 'normal', now())
  on conflict (team_id) do update set formation = '4-4-2',
    lineup_assignments = excluded.lineup_assignments,
    bench_assignments = excluded.bench_assignments,
    captain_player_id = excluded.captain_player_id, updated_at = now();

  return jsonb_build_object(
    'success', true, 'players', 18, 'starters', 11, 'bench', 7,
    'total', total, 'captain', captain
  );
end;
$function$;
revoke all on function public.fantasy_random_team(uuid) from public, anon;
grant execute on function public.fantasy_random_team(uuid) to authenticated, service_role;

-- 3) Modo Carrera: resultado de partido acotado y del dueno.
CREATE OR REPLACE FUNCTION public.career_apply_fixture_club_result(p_fixture_id uuid, p_club_id uuid, p_scored integer, p_conceded integer, p_gate_revenue numeric DEFAULT 0)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_fixture public.career_save_fixtures%rowtype;
  v_applied jsonb;
  v_updated integer;
begin
  select * into v_fixture
  from public.career_save_fixtures
  where id = p_fixture_id
  for update;

  if not found then
    raise exception 'Partido de carrera no encontrado';
  end if;
  if p_club_id not in (v_fixture.home_club_id, v_fixture.away_club_id) then
    raise exception 'El club no pertenece a este partido';
  end if;
  -- Limites fisicos del motor: sin nulos (un nulo dejaba goles/puntos a
  -- null), marcador acotado y taquilla acotada (capacidad maxima del
  -- estadio x precio; antes se podia sumar presupuesto arbitrario).
  if p_scored is null or p_conceded is null
     or p_scored < 0 or p_scored > 20
     or p_conceded < 0 or p_conceded > 20
     or coalesce(p_gate_revenue,0) < 0
     or coalesce(p_gate_revenue,0) > 500000 then
    raise exception 'Estadísticas de partido no válidas';
  end if;
  -- Solo el dueno de la partida (o service_role, sin auth.uid) aplica
  -- resultados; la RLS ya lo cubria, esto lo hace explicito y auditable.
  if auth.uid() is not null and not exists (
       select 1 from public.career_saves s
        where s.id = v_fixture.save_id and s.user_id = auth.uid()) then
    raise exception 'Esta partida no es tuya';
  end if;

  v_applied := coalesce(v_fixture.match_state->'club_results_applied', '[]'::jsonb);
  if v_applied ? p_club_id::text then
    return false;
  end if;

  update public.career_save_clubs
  set played = played + 1,
      wins = wins + case when p_scored > p_conceded then 1 else 0 end,
      draws = draws + case when p_scored = p_conceded then 1 else 0 end,
      losses = losses + case when p_scored < p_conceded then 1 else 0 end,
      goals_for = goals_for + p_scored,
      goals_against = goals_against + p_conceded,
      points = points + case when p_scored > p_conceded then 3 when p_scored = p_conceded then 1 else 0 end,
      budget = budget + coalesce(p_gate_revenue,0)
  where id = p_club_id and save_id = v_fixture.save_id;
  get diagnostics v_updated = row_count;

  if v_updated <> 1 then
    raise exception 'No se pudo actualizar la clasificación del club';
  end if;

  update public.career_save_fixtures
  set match_state = jsonb_set(
    coalesce(match_state, '{}'::jsonb),
    '{club_results_applied}',
    v_applied || to_jsonb(p_club_id::text),
    true
  )
  where id = p_fixture_id;

  return true;
end;
$function$;
revoke all on function public.career_apply_fixture_club_result(uuid,uuid,integer,integer,numeric) from public, anon;
grant execute on function public.career_apply_fixture_club_result(uuid,uuid,integer,integer,numeric) to authenticated, service_role;

-- 4) Higiene: las funciones de trigger no son RPC. Directas ya fallaban
--    en Postgres, pero anon/authenticated tenian EXECUTE via PostgREST.
revoke all on function public.validate_fantasy_lineup() from public, anon, authenticated;
revoke all on function public.validate_fantasy_bench() from public, anon, authenticated;
revoke all on function public.fantasy_snapshot_next_round() from public, anon, authenticated;
revoke all on function public.guard_fantasy_round_window() from public, anon, authenticated;
