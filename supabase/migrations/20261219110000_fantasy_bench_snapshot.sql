-- Snapshot incluye banquillo.
create or replace function public.lock_fantasy_round(p_round_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer; v_starts timestamptz;
begin
  select starts_at into v_starts from public.fantasy_rounds where id = p_round_id;
  if v_starts is null then raise exception 'Jornada no encontrada.'; end if;
  if now() > v_starts + interval '120 seconds' then
    raise exception 'Jornada ya comenzada: no se crean snapshots retroactivos.';
  end if;
  insert into public.fantasy_round_snapshots
    (team_id, round_id, formation, lineup_assignments, bench_assignments, captain_player_id, tactic_style, tactic_intensity)
  select s.team_id, p_round_id, s.formation, s.lineup_assignments, s.bench_assignments,
         s.captain_player_id, s.tactic_style, s.tactic_intensity
    from public.fantasy_team_settings s
  on conflict (team_id, round_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end; $$;
revoke all on function public.lock_fantasy_round(uuid) from public, anon, authenticated;
