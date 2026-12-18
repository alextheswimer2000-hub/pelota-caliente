-- Paso 1 (auditoría 2026-12-18): registrar en servidor sin cambiar aún el cálculo.
-- Basket: evento por tiro con timestamp de servidor. Fantasy: snapshot por jornada.

create table if not exists public.basketball_shots (
  run_id uuid not null references public.basketball_runs(id) on delete cascade,
  seq integer not null check (seq > 0),
  made boolean not null default false,
  registered_at timestamptz not null default now(),
  confirmed_at timestamptz,
  primary key (run_id, seq)
);
alter table public.basketball_shots enable row level security;

create or replace function public.basketball_register_shot(p_run_id uuid, p_seq integer, p_made boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_run public.basketball_runs%rowtype;
  v_last timestamptz;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar.'; end if;
  if p_seq is null or p_seq <= 0 or p_seq > 200 then raise exception 'Secuencia de tiro no válida.'; end if;
  select * into v_run from public.basketball_runs where id = p_run_id and user_id = v_user;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'La partida ya ha terminado.'; end if;
  if now() > v_run.started_at + make_interval(secs => v_run.mode_seconds + 30) then
    raise exception 'La partida ha caducado.';
  end if;
  if not p_made then
    select max(registered_at) into v_last from public.basketball_shots where run_id = p_run_id;
    if v_last is not null and now() - v_last < interval '1.0 seconds' then
      raise exception 'Ritmo de tiros no válido.';
    end if;
  end if;
  insert into public.basketball_shots(run_id, seq, made, confirmed_at)
  values (p_run_id, p_seq, p_made, case when p_made then now() else null end)
  on conflict (run_id, seq) do update
    set made = public.basketball_shots.made or excluded.made,
        confirmed_at = coalesce(public.basketball_shots.confirmed_at, excluded.confirmed_at);
end;
$$;
revoke all on function public.basketball_register_shot(uuid, integer, boolean) from public, anon;
grant execute on function public.basketball_register_shot(uuid, integer, boolean) to authenticated;

create table if not exists public.fantasy_round_snapshots (
  team_id uuid not null,
  round_id uuid not null references public.fantasy_rounds(id) on delete cascade,
  formation text,
  lineup_assignments jsonb not null default '{}'::jsonb,
  captain_player_id uuid,
  tactic_style text,
  tactic_intensity text,
  locked_at timestamptz not null default now(),
  primary key (team_id, round_id)
);
alter table public.fantasy_round_snapshots enable row level security;

create or replace function public.lock_fantasy_round(p_round_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.fantasy_round_snapshots
    (team_id, round_id, formation, lineup_assignments, captain_player_id, tactic_style, tactic_intensity)
  select s.team_id, p_round_id, s.formation, s.lineup_assignments,
         s.captain_player_id, s.tactic_style, s.tactic_intensity
    from public.fantasy_team_settings s
  on conflict (team_id, round_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.lock_fantasy_round(uuid) from public, anon, authenticated;
