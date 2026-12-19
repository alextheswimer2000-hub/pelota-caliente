-- Tanda C juegos/comunidad: el servidor manda en porra, Fantasy y perfiles.
-- Aplicada en Supabase el 2026-12-19 (versión 20261219220000,
-- juegos_comunidad_autoridad) y versionada aquí tal como quedó en
-- producción, incluida la política de lectura pública de porra_matches
-- que necesita el cliente. Es idempotente: puede reaplicarse sin daño.
--
-- 1) Porra: partidos y resultados viven en porra_matches y solo los
--    escribe el sincronizador (service_role, sincronizar_porra.py).
--    El cliente ya no crea partidos ni manda resultados al ranking.
-- 2) Fantasy/perfiles: grants por columna; el cliente no puede tocar
--    presupuesto, puntos ni username/avatar directamente.
-- 3) Ligas Fantasy: crear/unirse solo por RPC, no escribiendo tablas.

-- ---------------------------------------------------------------- porra
alter table public.porra_matches
  add column if not exists home_goals integer,
  add column if not exists away_goals integer,
  add column if not exists status text not null default 'SCHEDULED',
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'porra_matches_goals_check'
      and conrelid = 'public.porra_matches'::regclass
  ) then
    alter table public.porra_matches
      add constraint porra_matches_goals_check check (
        (home_goals is null or home_goals between 0 and 30)
        and (away_goals is null or away_goals between 0 and 30)
      );
  end if;
end $$;

alter table public.porra_matches enable row level security;
alter table public.porra_predictions enable row level security;

-- Lectura pública de partidos/resultados; escritura solo service_role.
drop policy if exists porra_matches_public_read on public.porra_matches;
create policy porra_matches_public_read on public.porra_matches
  for select to anon, authenticated using (true);
revoke insert, update, delete, truncate
  on public.porra_matches, public.porra_predictions from anon, authenticated;
grant select on public.porra_matches to anon, authenticated;

-- Guardar pronóstico: el partido debe existir ya en porra_matches
-- (sincronizado en servidor). Competición, equipos y cierre no los
-- aporta el cliente; los parámetros antiguos se ignoran.
create or replace function public.porra_submit(
  p_match_id text, p_competition text, p_home text, p_away text,
  p_kickoff timestamptz, p_home_goals integer, p_away_goals integer
) returns jsonb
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
  if v_match.kickoff <= now() or v_match.status = 'FINISHED' then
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

-- Firma corta que usa el cliente actual: solo id y goles.
create or replace function public.porra_submit(
  p_match_id text, p_home_goals integer, p_away_goals integer
) returns jsonb
language sql security definer set search_path to ''
as $$
  select public.porra_submit(p_match_id, null, null, null, null,
                             p_home_goals, p_away_goals);
$$;

-- Ranking semanal desde los resultados guardados en servidor.
-- Nombre público: siempre el username; un correo jamás se muestra.
create or replace function public.porra_ranking(p_week_start date)
returns jsonb
language sql security definer set search_path to ''
as $$
  with scored as (
    select p.user_id,
      case when p.home_goals = m.home_goals and p.away_goals = m.away_goals then 5
           when sign(p.home_goals - p.away_goals) = sign(m.home_goals - m.away_goals) then 3
           else 0 end as points,
      (p.home_goals = m.home_goals and p.away_goals = m.away_goals) as exact
    from public.porra_predictions p
    join public.porra_matches m on m.match_id = p.match_id
    where m.status = 'FINISHED'
      and m.home_goals is not null and m.away_goals is not null
      and (m.kickoff at time zone 'Europe/Madrid')::date
          between p_week_start and p_week_start + 6
  )
  select coalesce(jsonb_agg(row order by (row->>'points')::integer desc,
                                         (row->>'exact')::integer desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'username', case when pr.username is null or pr.username like '%@%'
                       then 'Jugador' else pr.username end,
      'points', sum(s.points), 'exact', count(*) filter (where s.exact),
      'played', count(*)) as row
    from scored s
    left join public.profiles pr on pr.id = s.user_id
    group by s.user_id, pr.username
    order by sum(s.points) desc, count(*) filter (where s.exact) desc
    limit 50
  ) t;
$$;

-- Firma antigua: los resultados que mandaba el cliente se ignoran.
create or replace function public.porra_ranking(p_results jsonb, p_week_start date)
returns jsonb
language sql security definer set search_path to ''
as $$
  select public.porra_ranking(p_week_start);
$$;

revoke all on function public.porra_submit(text,text,text,text,timestamptz,integer,integer) from public, anon;
revoke all on function public.porra_submit(text,integer,integer) from public, anon;
revoke all on function public.porra_ranking(date) from public;
revoke all on function public.porra_ranking(jsonb,date) from public;
grant execute on function public.porra_submit(text,text,text,text,timestamptz,integer,integer) to authenticated;
grant execute on function public.porra_submit(text,integer,integer) to authenticated;
grant execute on function public.porra_ranking(date) to anon, authenticated;
grant execute on function public.porra_ranking(jsonb,date) to anon, authenticated;

-- ------------------------------------------------- Fantasy y perfiles
-- fantasy_teams: crear con presupuesto válido y 0 puntos; después el
-- cliente solo puede renombrar el equipo. Presupuesto y puntos los
-- mueven las RPC/servidor.
drop policy if exists "create own teams" on public.fantasy_teams;
create policy "create own teams" on public.fantasy_teams
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and budget = any (array[100.00, 130.00])
    and total_points = 0
  );
revoke insert, update, delete on public.fantasy_teams from anon;
revoke update, delete on public.fantasy_teams from authenticated;
grant select on public.fantasy_teams to anon, authenticated;
grant insert on public.fantasy_teams to authenticated;
grant update (team_name) on public.fantasy_teams to authenticated;

-- profiles: username/avatar solo por RPC (claim_username); el cliente
-- únicamente actualiza sus equipos favoritos.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (favorite_team_id, favorite_team_ids)
  on public.profiles to authenticated;

-- Ligas Fantasy: crear/unirse/consultar por RPC SECURITY DEFINER
-- (create_fantasy_league, join_fantasy_league, join_public_fantasy_league,
-- get_fantasy_league_standings); sin escritura directa de tablas.
revoke insert, update, delete on public.fantasy_leagues from anon, authenticated;
grant select on public.fantasy_leagues to authenticated;
revoke all on function public.create_fantasy_league(uuid,text,boolean) from public, anon;
revoke all on function public.join_fantasy_league(text,uuid) from public, anon;
revoke all on function public.join_public_fantasy_league(uuid) from public, anon;
revoke all on function public.get_fantasy_league_standings(uuid) from public, anon;
grant execute on function public.create_fantasy_league(uuid,text,boolean) to authenticated;
grant execute on function public.join_fantasy_league(text,uuid) to authenticated;
grant execute on function public.join_public_fantasy_league(uuid) to authenticated;
grant execute on function public.get_fantasy_league_standings(uuid) to authenticated;

-- Rollback: reaplicar 20261219150000_porra_semanal.sql restaura las RPC
-- antiguas; las columnas nuevas de porra_matches pueden quedarse (no
-- estorban) o borrarse con alter table ... drop column. Los grants por
-- columna se revierten con grant update/insert de tabla a authenticated,
-- pero eso reabre presupuesto/puntos/username al cliente: no hacerlo
-- sin cerrar antes el cliente que dependa de ello.
