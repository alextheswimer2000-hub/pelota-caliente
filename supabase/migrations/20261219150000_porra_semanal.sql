-- Porra semanal: pronósticos con cierre validado en servidor y ranking.
-- El primer pronóstico de un partido registra su horario canónico; después
-- nadie puede cambiarlo, y ningún pronóstico se acepta tras el inicio.
create table if not exists public.porra_matches (
  match_id text primary key,
  competition text not null,
  home_team text not null,
  away_team text not null,
  kickoff timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.porra_predictions (
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id text not null references public.porra_matches(match_id) on delete cascade,
  home_goals integer not null check (home_goals between 0 and 15),
  away_goals integer not null check (away_goals between 0 and 15),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
alter table public.porra_matches enable row level security;
alter table public.porra_predictions enable row level security;
-- Sin políticas directas: todo pasa por las RPC SECURITY DEFINER de abajo.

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

  select * into v_match from public.porra_matches where match_id = p_match_id for update;
  if not found then
    if p_kickoff <= now() then raise exception 'Ese partido ya ha empezado.'; end if;
    if p_kickoff > now() + interval '8 days' then
      raise exception 'Solo se puede pronosticar la próxima semana.';
    end if;
    insert into public.porra_matches(match_id, competition, home_team, away_team, kickoff)
    values (p_match_id, left(coalesce(p_competition,''),80),
            left(coalesce(p_home,''),80), left(coalesce(p_away,''),80), p_kickoff)
    on conflict (match_id) do nothing;
    select * into v_match from public.porra_matches where match_id = p_match_id for update;
  end if;

  if v_match.kickoff <= now() then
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

create or replace function public.porra_my_predictions()
returns jsonb
language sql security definer set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'match_id', p.match_id, 'home_goals', p.home_goals,
    'away_goals', p.away_goals, 'kickoff', m.kickoff)), '[]'::jsonb)
  from public.porra_predictions p
  join public.porra_matches m on m.match_id = p.match_id
  where p.user_id = auth.uid()
    and m.kickoff > now() - interval '14 days';
$$;

-- Ranking semanal: los resultados públicos (datos_marcadores.json) se pasan
-- como [{match_id, home_goals, away_goals}]; los puntos se calculan aquí:
-- resultado exacto 5, signo 1X2 acertado 3.
create or replace function public.porra_ranking(p_results jsonb, p_week_start date)
returns jsonb
language sql security definer set search_path to ''
as $$
  with results as (
    select r->>'match_id' as match_id,
           (r->>'home_goals')::integer as hg,
           (r->>'away_goals')::integer as ag
    from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) r
    where (r->>'home_goals') ~ '^[0-9]{1,2}$'
      and (r->>'away_goals') ~ '^[0-9]{1,2}$'
  ), scored as (
    select p.user_id,
      case when p.home_goals = r.hg and p.away_goals = r.ag then 5
           when sign(p.home_goals - p.away_goals) = sign(r.hg - r.ag) then 3
           else 0 end as points,
      (p.home_goals = r.hg and p.away_goals = r.ag) as exact
    from public.porra_predictions p
    join public.porra_matches m on m.match_id = p.match_id
    join results r on r.match_id = p.match_id
    where (m.kickoff at time zone 'Europe/Madrid')::date
          between p_week_start and p_week_start + 6
  )
  select coalesce(jsonb_agg(row order by (row->>'points')::integer desc, (row->>'exact')::integer desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'username', coalesce(pr.username, 'Jugador'),
      'points', sum(s.points), 'exact', count(*) filter (where s.exact),
      'played', count(*)) as row
    from scored s
    left join public.profiles pr on pr.id = s.user_id
    group by s.user_id, pr.username
    order by sum(s.points) desc, count(*) filter (where s.exact) desc
    limit 50
  ) t;
$$;

revoke all on function public.porra_submit(text,text,text,text,timestamptz,integer,integer) from public, anon;
revoke all on function public.porra_my_predictions() from public, anon;
revoke all on function public.porra_ranking(jsonb,date) from public;
grant execute on function public.porra_submit(text,text,text,text,timestamptz,integer,integer) to authenticated;
grant execute on function public.porra_my_predictions() to authenticated;
grant execute on function public.porra_ranking(jsonb,date) to anon, authenticated;
