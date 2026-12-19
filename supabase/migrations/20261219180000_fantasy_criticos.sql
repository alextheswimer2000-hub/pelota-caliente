-- Críticos Fantasy: alineación parcial, mercado suficiente para 18,
-- snapshots de jornadas futuras, venta de titular sin borrar puntos ni revertir.
-- Idempotente: create or replace / drop trigger if exists.

-- 1) Alineación parcial persiste: 0..11 titulares (antes solo 0 u 11 exactos,
--    así que guardar un once a medias era rechazado y no persistía en cuenta).
create or replace function public.validate_fantasy_lineup()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_count integer; v_distinct integer; v_owned integer;
begin
  if new.lineup_assignments is null or jsonb_typeof(new.lineup_assignments) <> 'object' then
    raise exception 'Alineación no válida.';
  end if;
  if exists (select 1 from jsonb_object_keys(new.lineup_assignments) k
             where k !~ '^(POR|DEF|MED|DEL)-[0-9]+$') then
    raise exception 'Alineación no válida: puesto desconocido.';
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
  return new;
end;
$function$;

-- 2) Mercado suficiente para plantilla de 18: cupo de ofertas disponibles por
--    posición (POR 6, DEF 18, MED 18, DEL 12) desde el pool con valor de mercado.
--    Se repone al comprar (buy_market_player) y al sincronizar el pipeline.
create or replace function public.fantasy_ensure_market_offers(p_competition_slug text default null)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_inserted integer := 0;
  v_count integer;
  comp record;
  quota record;
begin
  update public.market_listings
     set status = 'expired'
   where status = 'available'
     and market_day < (now() at time zone 'utc')::date
     and (p_competition_slug is null or competition_slug = p_competition_slug);

  for comp in
    select distinct competition_slug from public.fantasy_player_market_values
     where p_competition_slug is null or competition_slug = p_competition_slug
  loop
    for quota in
      select * from (values ('POR', 6), ('DEF', 18), ('MED', 18), ('DEL', 12))
        as q(position, target)
    loop
      select count(*) into v_count
        from public.market_listings ml
        join public.players p on p.id = ml.player_id
       where ml.competition_slug = comp.competition_slug
         and ml.status = 'available'
         and ml.market_day = (now() at time zone 'utc')::date
         and p.position = quota.position;
      if v_count < quota.target then
        insert into public.market_listings
          (competition_slug, player_id, listed_price, market_day, status)
        select comp.competition_slug, v.player_id, v.current_value,
               (now() at time zone 'utc')::date, 'available'
          from public.fantasy_player_market_values v
          join public.players p on p.id = v.player_id
         where v.competition_slug = comp.competition_slug
           and p.position = quota.position
           and p.active and not coalesce(p.injured, false)
           and v.current_value > 0
           and not exists (select 1 from public.market_listings ml
                            where ml.competition_slug = comp.competition_slug
                              and ml.market_day = (now() at time zone 'utc')::date
                              and ml.player_id = v.player_id)
         order by md5(v.player_id::text || (now() at time zone 'utc')::date::text)
         limit (quota.target - v_count)
        on conflict (competition_slug, market_day, player_id) do nothing;
        get diagnostics v_count = row_count;
        v_inserted := v_inserted + v_count;
      end if;
    end loop;
  end loop;
  return v_inserted;
end;
$function$;
revoke all on function public.fantasy_ensure_market_offers(text) from public, anon, authenticated;
grant execute on function public.fantasy_ensure_market_offers(text) to service_role;

-- Compra: reponer el mercado tras cada fichaje para que siempre queden
-- ofertas suficientes para completar una plantilla de 18.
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
  perform public.fantasy_ensure_market_offers(t.competition_slug);

  return jsonb_build_object(
    'success', true, 'player_id', l.player_id, 'price', l.listed_price,
    'roster_count', current_count + 1, 'roster_max', 18
  );
end;
$function$;

-- 3) Snapshots y jornadas futuras.
--    Antes: lock_fantasy_round congelaba cualquier jornada futura al llamarlo
--    (y para equipos de TODAS las competiciones), y solo se intentaba en una
--    ventana de 120 s tras el inicio, sin cron: resultado, 0 snapshots.
--    Ahora: antes del inicio el snapshot es provisional y se refresca con cada
--    cambio de ajustes; al comenzar queda congelado. Si falta tras el inicio,
--    solo se crea con ajustes anteriores al inicio (sin retroactividad).
create or replace function public.lock_fantasy_round(p_round_id uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_count integer; v_round public.fantasy_rounds%rowtype;
begin
  select * into v_round from public.fantasy_rounds where id = p_round_id;
  if not found or v_round.starts_at is null then
    raise exception 'Jornada no encontrada.';
  end if;
  if now() < v_round.starts_at then
    insert into public.fantasy_round_snapshots
      (team_id, round_id, formation, lineup_assignments, bench_assignments,
       captain_player_id, tactic_style, tactic_intensity, locked_at)
    select s.team_id, p_round_id, s.formation, s.lineup_assignments,
           s.bench_assignments, s.captain_player_id, s.tactic_style,
           s.tactic_intensity, now()
      from public.fantasy_team_settings s
      join public.fantasy_teams t
        on t.id = s.team_id and t.competition_slug = v_round.competition_slug
    on conflict (team_id, round_id) do update set
      formation = excluded.formation,
      lineup_assignments = excluded.lineup_assignments,
      bench_assignments = excluded.bench_assignments,
      captain_player_id = excluded.captain_player_id,
      tactic_style = excluded.tactic_style,
      tactic_intensity = excluded.tactic_intensity,
      locked_at = now();
  else
    insert into public.fantasy_round_snapshots
      (team_id, round_id, formation, lineup_assignments, bench_assignments,
       captain_player_id, tactic_style, tactic_intensity, locked_at)
    select s.team_id, p_round_id, s.formation, s.lineup_assignments,
           s.bench_assignments, s.captain_player_id, s.tactic_style,
           s.tactic_intensity, now()
      from public.fantasy_team_settings s
      join public.fantasy_teams t
        on t.id = s.team_id and t.competition_slug = v_round.competition_slug
     where t.created_at <= v_round.starts_at
       and s.updated_at <= v_round.starts_at
    on conflict (team_id, round_id) do nothing;
  end if;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;
revoke all on function public.lock_fantasy_round(uuid) from public, anon, authenticated;
grant execute on function public.lock_fantasy_round(uuid) to service_role;

-- Cada guardado de ajustes refresca el snapshot provisional de la próxima
-- jornada futura de la competición del equipo.
create or replace function public.fantasy_snapshot_next_round()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_round_id uuid; v_slug text;
begin
  select competition_slug into v_slug from public.fantasy_teams where id = new.team_id;
  if v_slug is null then return new; end if;
  select id into v_round_id from public.fantasy_rounds
   where competition_slug = v_slug and starts_at > now()
   order by starts_at limit 1;
  if v_round_id is null then return new; end if;
  insert into public.fantasy_round_snapshots
    (team_id, round_id, formation, lineup_assignments, bench_assignments,
     captain_player_id, tactic_style, tactic_intensity, locked_at)
  values (new.team_id, v_round_id, new.formation, new.lineup_assignments,
          new.bench_assignments, new.captain_player_id, new.tactic_style,
          new.tactic_intensity, now())
  on conflict (team_id, round_id) do update set
    formation = excluded.formation,
    lineup_assignments = excluded.lineup_assignments,
    bench_assignments = excluded.bench_assignments,
    captain_player_id = excluded.captain_player_id,
    tactic_style = excluded.tactic_style,
    tactic_intensity = excluded.tactic_intensity,
    locked_at = now();
  return new;
end;
$function$;
drop trigger if exists fantasy_settings_snapshot_next_round on public.fantasy_team_settings;
create trigger fantasy_settings_snapshot_next_round
  after insert or update on public.fantasy_team_settings
  for each row execute function public.fantasy_snapshot_next_round();

-- Limpieza: snapshots de equipos de otra competición (el lock antiguo los creaba).
delete from public.fantasy_round_snapshots s
 using public.fantasy_teams t, public.fantasy_rounds fr
 where t.id = s.team_id and fr.id = s.round_id
   and t.competition_slug <> fr.competition_slug;

-- 4) Venta de titular: si no hay suplente de su posición, el puesto queda libre
--    (antes el vendido seguía en el once/capitanía y el guardado podía revertir
--    toda la venta por el trigger de validación).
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

    select key into bench_key from jsonb_each_text(new_bench)
     where value = p_player_id::text limit 1;
    if bench_key is not null then new_bench := new_bench - bench_key; end if;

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
      else
        new_lineup := new_lineup - starter_key;
        if new_captain = p_player_id then
          select value::uuid into new_captain from jsonb_each_text(new_lineup) limit 1;
        end if;
      end if;
    elsif new_captain = p_player_id then
      select value::uuid into new_captain from jsonb_each_text(new_lineup) limit 1;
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

-- 5) Puntos: recalcular también equipos que tuvieron al jugador en un snapshot
--    aunque ya lo hayan vendido (antes solo propietarios actuales).
create or replace function public.recalculate_fantasy_points_after_points_insert()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare affected record;
begin
  for affected in
    select distinct team_id from (
      select t.id as team_id
        from new_rows n
        join public.team_players tp on tp.player_id = n.player_id
        join public.fantasy_teams t
          on t.id = tp.team_id and t.competition_slug = n.competition_slug
      union
      select s.team_id
        from new_rows n
        join public.fantasy_rounds fr
          on fr.competition_slug = n.competition_slug and fr.round_label = n.round_label
        join public.fantasy_round_snapshots s on s.round_id = fr.id
       where s.lineup_assignments::text like '%' || n.player_id::text || '%'
          or s.bench_assignments::text like '%' || n.player_id::text || '%'
    ) teams
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_update()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare affected record;
begin
  for affected in
    select distinct team_id from (
      select t.id as team_id
        from (select player_id, competition_slug, round_label from old_rows
              union select player_id, competition_slug, round_label from new_rows) changed
        join public.team_players tp on tp.player_id = changed.player_id
        join public.fantasy_teams t
          on t.id = tp.team_id and t.competition_slug = changed.competition_slug
      union
      select s.team_id
        from (select player_id, competition_slug, round_label from old_rows
              union select player_id, competition_slug, round_label from new_rows) changed
        join public.fantasy_rounds fr
          on fr.competition_slug = changed.competition_slug
         and fr.round_label = changed.round_label
        join public.fantasy_round_snapshots s on s.round_id = fr.id
       where s.lineup_assignments::text like '%' || changed.player_id::text || '%'
          or s.bench_assignments::text like '%' || changed.player_id::text || '%'
    ) teams
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_delete()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare affected record;
begin
  for affected in
    select distinct team_id from (
      select t.id as team_id
        from old_rows o
        join public.team_players tp on tp.player_id = o.player_id
        join public.fantasy_teams t
          on t.id = tp.team_id and t.competition_slug = o.competition_slug
      union
      select s.team_id
        from old_rows o
        join public.fantasy_rounds fr
          on fr.competition_slug = o.competition_slug and fr.round_label = o.round_label
        join public.fantasy_round_snapshots s on s.round_id = fr.id
       where s.lineup_assignments::text like '%' || o.player_id::text || '%'
          or s.bench_assignments::text like '%' || o.player_id::text || '%'
    ) teams
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

-- Recálculo: snapshots al comenzar/refrescar futura y puntos sin depender de la plantilla actual.
CREATE OR REPLACE FUNCTION public.recalculate_fantasy_points(p_competition_slug text DEFAULT NULL::text, p_team_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record;
begin
  -- Congelar jornadas ya comenzadas (snapshot provisional previo o, si falta,
  -- solo con ajustes anteriores al inicio) y refrescar la próxima futura.
  for r in select id from public.fantasy_rounds
            where starts_at <= now() and starts_at > now() - interval '30 days'
              and (p_competition_slug is null or competition_slug = p_competition_slug)
  loop perform public.lock_fantasy_round(r.id); end loop;
  for r in select distinct on (competition_slug) id from public.fantasy_rounds
            where starts_at > now()
              and (p_competition_slug is null or competition_slug = p_competition_slug)
            order by competition_slug, starts_at
  loop perform public.lock_fantasy_round(r.id); end loop;
  update public.fantasy_teams t
  set total_points = coalesce((
    with snap as (
      select s.round_id, s.lineup_assignments, s.bench_assignments,
             s.captain_player_id, s.tactic_style, s.tactic_intensity,
             fr.round_label, fr.status as round_status
        from public.fantasy_round_snapshots s
        join public.fantasy_rounds fr
          on fr.id = s.round_id and fr.competition_slug = t.competition_slug
       where s.team_id = t.id
    ),
    starters_raw as (
      select s.*, slot.k as slot_key, slot.v as player_id_text, p.position,
             exists (select 1 from public.player_match_points pmp
                      where pmp.player_id::text = slot.v
                        and pmp.competition_slug = t.competition_slug
                        and pmp.round_label = s.round_label
                        and pmp.is_final = true) as has_final
        from snap s
        cross join lateral jsonb_each_text(coalesce(s.lineup_assignments, '{}'::jsonb)) as slot(k, v)
        left join public.players p on p.id::text = slot.v
    ),
    starters as (
      select distinct on (round_id, player_id_text) *
        from starters_raw order by round_id, player_id_text, slot_key
    ),
    bench_raw as (
      select s.*, slot.k as bench_key, slot.v as player_id_text, p.position,
             case when slot.k ~ '^bench-[0-9]+$'
                  then substring(slot.k from 7)::integer else 1000 end as bench_order,
             exists (select 1 from public.player_match_points pmp
                      where pmp.player_id::text = slot.v
                        and pmp.competition_slug = t.competition_slug
                        and pmp.round_label = s.round_label
                        and pmp.is_final = true) as has_final
        from snap s
        cross join lateral jsonb_each_text(coalesce(s.bench_assignments, '{}'::jsonb)) as slot(k, v)
        left join public.players p on p.id::text = slot.v
    ),
    bench as (
      select distinct on (round_id, player_id_text) *
        from bench_raw order by round_id, player_id_text, bench_order, bench_key
    ),
    missing as (
      select st.*,
             row_number() over (partition by st.round_id, st.position
                                order by st.slot_key) as rn_pos
        from starters st
       where not st.has_final and st.round_status = 'finished'
    ),
    eligible_bench as (
      select b.*,
             row_number() over (partition by b.round_id, b.position
                                order by b.bench_order, b.bench_key) as rn_pos
        from bench b
       where b.has_final
         and not exists (select 1 from starters st
                          where st.round_id = b.round_id
                            and st.player_id_text = b.player_id_text)
    ),
    same_pos_pairs as (
      select m.round_id, m.player_id_text as missing_id, b.player_id_text as sub_id
        from missing m
        join eligible_bench b
          on b.round_id = m.round_id
         and b.position is not distinct from m.position
         and b.rn_pos = m.rn_pos
    ),
    remaining_missing as (
      select m.*,
             row_number() over (partition by m.round_id order by m.slot_key) as rn
        from missing m
       where not exists (select 1 from same_pos_pairs sp
                          where sp.round_id = m.round_id
                            and sp.missing_id = m.player_id_text)
    ),
    remaining_bench as (
      select b.*,
             row_number() over (partition by b.round_id
                                order by b.bench_order, b.bench_key) as rn
        from eligible_bench b
       where not exists (select 1 from same_pos_pairs sp
                          where sp.round_id = b.round_id
                            and sp.sub_id = b.player_id_text)
    ),
    fallback_pairs as (
      select rm.round_id, rm.player_id_text as missing_id, rb.player_id_text as sub_id
        from remaining_missing rm
        join remaining_bench rb
          on rb.round_id = rm.round_id and rb.rn = rm.rn
    ),
    subs as (
      select * from same_pos_pairs
      union all
      select * from fallback_pairs
    ),
    effective as (
      select round_id, round_label, captain_player_id, tactic_style,
             tactic_intensity, player_id_text
        from starters where has_final
      union all
      select b.round_id, b.round_label, b.captain_player_id, b.tactic_style,
             b.tactic_intensity, b.player_id_text
        from bench b
        join subs on subs.round_id = b.round_id and subs.sub_id = b.player_id_text
    )
    select sum(round(pmp.points
      * case when e.captain_player_id::text = e.player_id_text then 1.5 else 1.0 end
      * case when e.tactic_style = 'possession' and p.position = 'MED' then 1.05
             when e.tactic_style = 'counter' and p.position = 'DEL' then 1.05
             when e.tactic_style = 'pressing' and p.position in ('MED','DEL') then 1.03
             when e.tactic_style = 'lowblock' and p.position in ('POR','DEF') then 1.05
             else 1.0 end
      * case e.tactic_intensity when 'high' then 1.02 when 'calm' then 0.98 else 1.0 end
    , 2))
    from effective e
    -- Sin join a team_players: vender a un titular no borra los puntos que
    -- ya ganó en snapshots de jornadas anteriores.
    join public.players p on p.id::text = e.player_id_text
    join public.player_match_points pmp
      on pmp.player_id = p.id
     and pmp.competition_slug = t.competition_slug
     and pmp.round_label = e.round_label
     and pmp.is_final = true
  ), 0)
  where (p_competition_slug is null or t.competition_slug = p_competition_slug)
    and (p_team_id is null or t.id = p_team_id);
end; $function$;

-- Poblar hoy el mercado con ofertas suficientes y refrescar snapshots futuros.
select public.fantasy_ensure_market_offers(null);
