-- Fantasy: porteros sin valor (Premier 0 POR -> equipo aleatorio imposible),
-- cierre de jornada que no se reabre y aleatorio con reintentos de presupuesto.
--
-- Causa raíz (pipeline): el pool se cortaba a top 50 por partidos/goles/
-- asistencias, así que porteros y defensas quedaban fuera y nunca recibían
-- valor de mercado. El pipeline ahora selecciona por cupo de posición; esta
-- migración rescata los porteros reales ya conocidos sin valor.
-- Evidencia de portero real: claves keeper_*/saves/punches/goals_conceded en
-- raw_stats (solo aparecen en porteros; verificado: 22 filas, todas POR
-- reales). No se rescata por competition_players: hay defensas mal
-- etiquetados como POR (LaLiga 103) y eso llenaría el mercado de falsos POR.

-- 1) Rescate de porteros con evidencia keeper y sin valor en su competición.
with keeper_evidence as (
  select s.competition_slug, s.player_id,
         round(least(20, greatest(1,
           3.0 + least(3.0, coalesce(s.appearances, 0) * 0.035)
               + case when s.rating is not null
                      then greatest(-1.0, least(2.5, (s.rating - 6.5) * 0.7))
                      else 0 end)), 2) as price
    from public.player_season_stats s
    join public.players p on p.id = s.player_id and p.position = 'POR' and p.active
   where s.raw_stats ?| array['saves','_ave_','keeper_sweeper','keeper__weeper',
                              'keeper_high_claim','keeper_diving_save',
                              'keeper_diving__ave','punches','punche_',
                              'goals_conceded','goal__conceded']
),
-- Competiciones sin ningún POR con valor: rescatar también al POR que ya
-- puntuó en ellas (Premier: Alisson Becker, 3 puntos, sin valor).
zero_keeper_competitions as (
  select distinct x.competition_slug, x.player_id, 3.10::numeric as price
    from public.player_match_points x
    join public.players p on p.id = x.player_id and p.position = 'POR' and p.active
   where not exists (
     select 1 from public.fantasy_player_market_values v
       join public.players vp on vp.id = v.player_id and vp.position = 'POR'
      where v.competition_slug = x.competition_slug)
),
rescued as (
  select competition_slug, player_id, max(price) as price
    from (select * from keeper_evidence
          union all select * from zero_keeper_competitions) u
   group by competition_slug, player_id
)
insert into public.competition_players (competition_slug, player_id)
select competition_slug, player_id from rescued
on conflict (competition_slug, player_id) do nothing;

with keeper_evidence as (
  select s.competition_slug, s.player_id,
         round(least(20, greatest(1,
           3.0 + least(3.0, coalesce(s.appearances, 0) * 0.035)
               + case when s.rating is not null
                      then greatest(-1.0, least(2.5, (s.rating - 6.5) * 0.7))
                      else 0 end)), 2) as price
    from public.player_season_stats s
    join public.players p on p.id = s.player_id and p.position = 'POR' and p.active
   where s.raw_stats ?| array['saves','_ave_','keeper_sweeper','keeper__weeper',
                              'keeper_high_claim','keeper_diving_save',
                              'keeper_diving__ave','punches','punche_',
                              'goals_conceded','goal__conceded']
),
zero_keeper_competitions as (
  select distinct x.competition_slug, x.player_id, 3.10::numeric as price
    from public.player_match_points x
    join public.players p on p.id = x.player_id and p.position = 'POR' and p.active
   where not exists (
     select 1 from public.fantasy_player_market_values v
       join public.players vp on vp.id = v.player_id and vp.position = 'POR'
      where v.competition_slug = x.competition_slug)
),
rescued as (
  select competition_slug, player_id, max(price) as price
    from (select * from keeper_evidence
          union all select * from zero_keeper_competitions) u
   group by competition_slug, player_id
)
insert into public.fantasy_player_market_values
  (competition_slug, player_id, current_value, previous_value, daily_change,
   target_value, last_snapshot_day, updated_at)
select competition_slug, player_id, price, null, 0, price,
       (now() at time zone 'utc')::date, now()
  from rescued
on conflict (competition_slug, player_id) do nothing;

-- Ofertas de hoy para los porteros rescatados (y resto de cupos si faltan).
select public.fantasy_ensure_market_offers(null);

-- 2) Una jornada nunca reabre su cierre: starts_at no se mueve a más tarde,
-- ends_at no se acorta y el estado no retrocede. Sin esto, una reejecución
-- del pipeline con el primer partido del día ya empezado solo veía los
-- partidos restantes, movía starts_at y el snapshot aceptaba cambios de
-- alineación posteriores al primer pitido (puntos retroactivos).
create or replace function public.guard_fantasy_round_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if old.starts_at is not null
     and (new.starts_at is null or new.starts_at > old.starts_at) then
    new.starts_at := old.starts_at;
  end if;
  if old.ends_at is not null
     and (new.ends_at is null or new.ends_at < old.ends_at) then
    new.ends_at := old.ends_at;
  end if;
  if old.status = 'finished' and new.status <> 'finished' then
    new.status := 'finished';
  elsif old.status = 'live' and new.status = 'upcoming' then
    new.status := 'live';
  end if;
  return new;
end;
$function$;

drop trigger if exists fantasy_rounds_guard_window on public.fantasy_rounds;
create trigger fantasy_rounds_guard_window
  before update on public.fantasy_rounds
  for each row execute function public.guard_fantasy_round_window();

-- 3) Equipo aleatorio: reintentar la selección si supera el presupuesto
-- (antes fallaba a la primera y pedía reintentar a mano) y exigir valor > 0.
create or replace function public.fantasy_random_team(p_team_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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

    foreach pos in array array['DEF','MED','DEL'] loop
      need := case pos when 'DEF' then 2 when 'MED' then 3 else 2 end;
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
