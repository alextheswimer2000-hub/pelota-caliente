-- Plantilla Fantasy de 18: 11 titulares + 7 suplentes reales en el banquillo.
-- Precios medios ~5,6 M: 18 jugadores cuestan ~100 M de media y el once+banquillo
-- mas barato ronda 92-94 M, asi que el presupuesto inicial sube de 100 a 130 M
-- y los equipos ya creados reciben +30 M para quedar en igualdad.

-- 1) Presupuesto inicial 130 M. La politica admite tambien 100 M para que una
--    copia antigua cacheada de fantasy.html pueda seguir creando equipos.
alter table public.fantasy_teams alter column budget set default 130.00;

drop policy if exists "create own teams" on public.fantasy_teams;
create policy "create own teams" on public.fantasy_teams
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and budget in (100.00, 130.00)
    and total_points = 0
  );

update public.fantasy_teams set budget = budget + 30;

-- 2) Comprar suplentes: la plantilla admite hasta 18 (antes 11).
create or replace function public.buy_market_player(p_team_id uuid, p_listing_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  t public.fantasy_teams%rowtype;
  l public.market_listings%rowtype;
  current_count integer;
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  select * into l from public.market_listings
   where id = p_listing_id and competition_slug = t.competition_slug
   for update;
  if not found or l.status <> 'available' then raise exception 'Este jugador ya no está disponible'; end if;

  select count(*) into current_count from public.team_players where team_id = t.id;
  if current_count >= 18 then
    raise exception 'Tu plantilla ya tiene 18 jugadores (11 titulares + 7 suplentes)';
  end if;
  if t.budget < l.listed_price then raise exception 'No tienes presupuesto suficiente'; end if;
  if exists (select 1 from public.team_players where team_id = t.id and player_id = l.player_id) then
    raise exception 'Ya tienes este jugador';
  end if;

  update public.fantasy_teams set budget = budget - l.listed_price where id = t.id;
  insert into public.team_players(team_id, player_id, purchase_price)
    values (t.id, l.player_id, l.listed_price);
  update public.market_listings set status = 'sold', sold_to_team_id = t.id where id = l.id;
  insert into public.market_transactions(listing_id, team_id, player_id, amount)
    values (l.id, t.id, l.player_id, l.listed_price);
  insert into public.fantasy_transfer_history(team_id, player_id, action, amount, listing_id)
    values (t.id, l.player_id, 'buy', l.listed_price, l.id);

  return jsonb_build_object(
    'success', true, 'player_id', l.player_id, 'price', l.listed_price,
    'roster_count', current_count + 1, 'roster_max', 18
  );
end;
$function$;
revoke all on function public.buy_market_player(uuid, uuid) from public, anon;
grant execute on function public.buy_market_player(uuid, uuid) to authenticated;

-- 3) Equipo aleatorio completo: once 4-4-2 + 7 suplentes (2 DEF, 3 MED, 2 DEL).
--    Si una competicion no tiene suficientes jugadores de una posicion para el
--    banquillo (p. ej. pocos DEF o ningun POR), se rellena con cualquier
--    jugador disponible restante: el banquillo no exige posicion concreta.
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
begin
  select * into t from public.fantasy_teams where id = p_team_id and user_id = auth.uid() for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;
  if exists (select 1 from public.team_players where team_id = t.id) then
    raise exception 'El equipo aleatorio solo está disponible con la plantilla vacía';
  end if;

  foreach pos in array array['POR','DEF','MED','DEL'] loop
    need := case pos when 'POR' then 1 when 'DEF' then 4 when 'MED' then 4 else 2 end;
    for r in
      select p.id, v.current_value as price from public.fantasy_player_market_values v
      join public.players p on p.id = v.player_id
      where v.competition_slug = t.competition_slug and p.position = pos
        and p.active and not coalesce(p.injured, false)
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
  if total > t.budget then
    raise exception 'El equipo aleatorio de 18 supera tu presupuesto, inténtalo otra vez';
  end if;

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
grant execute on function public.fantasy_random_team(uuid) to authenticated;

-- 4) Banquillo: ademas de maximo 7, sin repetir, sin titulares y solo jugadores
--    de la plantilla, las claves deben ser bench-0..bench-6 (orden de entrada).
create or replace function public.validate_fantasy_bench()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare v_count integer; v_distinct integer; v_owned integer; v_overlap integer;
begin
  if new.bench_assignments is null or jsonb_typeof(new.bench_assignments) <> 'object' then
    raise exception 'Banquillo no válido.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.bench_assignments) k
             where k !~ '^bench-[0-6]$') then
    raise exception 'Banquillo no válido: usa bench-0 a bench-6.';
  end if;
  select count(*), count(distinct value) into v_count, v_distinct
    from jsonb_each_text(new.bench_assignments);
  if v_count = 0 then return new; end if;
  if v_count > 7 then raise exception 'El banquillo admite máximo 7 suplentes.'; end if;
  if v_distinct <> v_count then raise exception 'Suplente repetido en el banquillo.'; end if;
  select count(*) into v_overlap from jsonb_each_text(new.bench_assignments) b
   where b.value in (select value from jsonb_each_text(coalesce(new.lineup_assignments, '{}'::jsonb)));
  if v_overlap > 0 then raise exception 'Un titular no puede estar también en el banquillo.'; end if;
  select count(*) into v_owned from public.team_players tp
   where tp.team_id = new.team_id
     and tp.player_id::text in (select value from jsonb_each_text(new.bench_assignments));
  if v_owned <> v_count then raise exception 'Los suplentes deben pertenecer a tu plantilla.'; end if;
  return new;
end;
$function$;

-- 5) Vender: si sale un suplente, sale del banquillo; si sale un titular y hay
--    un suplente de su misma posicion, asciende al once (y a capitan si hace
--    falta). El banquillo se reindexa bench-0.. conservando el orden.
create or replace function public.sell_fantasy_player(p_team_id uuid, p_player_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  t public.fantasy_teams%rowtype;
  owned public.team_players%rowtype;
  s public.fantasy_team_settings%rowtype;
  sold_position text;
  starter_key text;
  bench_key text;
  promoted uuid;
  new_lineup jsonb;
  new_bench jsonb;
  new_captain uuid;
begin
  select * into t from public.fantasy_teams
   where id = p_team_id and user_id = auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  select * into owned from public.team_players
   where team_id = t.id and player_id = p_player_id
   for update;
  if not found then raise exception 'Ese jugador no pertenece a tu equipo'; end if;

  insert into public.fantasy_transfer_history(team_id, player_id, action, amount)
    values (t.id, p_player_id, 'sell', owned.purchase_price);
  delete from public.team_players where id = owned.id;
  update public.fantasy_teams set budget = budget + owned.purchase_price where id = t.id;

  select * into s from public.fantasy_team_settings where team_id = t.id for update;
  if found then
    select position into sold_position from public.players where id = p_player_id;
    new_lineup := coalesce(s.lineup_assignments, '{}'::jsonb);
    new_bench := coalesce(s.bench_assignments, '{}'::jsonb);
    new_captain := s.captain_player_id;

    select key into starter_key from jsonb_each_text(new_lineup)
     where value = p_player_id::text limit 1;
    if starter_key is not null then
      select b.key, b.value::uuid into bench_key, promoted
        from jsonb_each_text(new_bench) b
        join public.players p on p.id = b.value::uuid
       where p.position = sold_position
       order by case when b.key ~ '^bench-[0-9]+$'
                     then substring(b.key from 7)::integer else 1000 end
       limit 1;
      if promoted is not null then
        new_lineup := jsonb_set(new_lineup, array[starter_key], to_jsonb(promoted::text));
        new_bench := new_bench - bench_key;
        if new_captain = p_player_id then new_captain := promoted; end if;
      end if;
    else
      select key into bench_key from jsonb_each_text(new_bench)
       where value = p_player_id::text limit 1;
      if bench_key is not null then new_bench := new_bench - bench_key; end if;
      if new_captain = p_player_id then
        select value::uuid into new_captain from jsonb_each_text(new_lineup) limit 1;
      end if;
    end if;

    select coalesce(jsonb_object_agg('bench-' || (rn - 1), value), '{}'::jsonb)
      into new_bench
      from (select value,
                   row_number() over (
                     order by case when key ~ '^bench-[0-9]+$'
                                   then substring(key from 7)::integer else 1000 end
                   ) as rn
              from jsonb_each_text(new_bench)) ordered_bench;

    if new_lineup is distinct from s.lineup_assignments
       or new_bench is distinct from s.bench_assignments
       or new_captain is distinct from s.captain_player_id then
      update public.fantasy_team_settings
         set lineup_assignments = new_lineup,
             bench_assignments = new_bench,
             captain_player_id = new_captain,
             updated_at = now()
       where team_id = t.id;
    end if;
  end if;

  return jsonb_build_object(
    'success', true, 'refund', owned.purchase_price, 'promoted_player_id', promoted
  );
end;
$function$;
revoke all on function public.sell_fantasy_player(uuid, uuid) from public, anon;
grant execute on function public.sell_fantasy_player(uuid, uuid) to authenticated;
