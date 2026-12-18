-- Fantasy estricto (auditoría GPT 2026-12-19). NO aplicado aún: para revisión.
-- 1) Snapshot solo antes del inicio (+120 s de gracia); nunca retroactivo.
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
    (team_id, round_id, formation, lineup_assignments, captain_player_id, tactic_style, tactic_intensity)
  select s.team_id, p_round_id, s.formation, s.lineup_assignments,
         s.captain_player_id, s.tactic_style, s.tactic_intensity
    from public.fantasy_team_settings s
  on conflict (team_id, round_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end; $$;
revoke all on function public.lock_fantasy_round(uuid) from public, anon, authenticated;

-- 2) Validación íntegra de alineación en servidor.
create or replace function public.validate_fantasy_lineup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count integer; v_distinct integer; v_owned integer;
begin
  if new.lineup_assignments is null or jsonb_typeof(new.lineup_assignments) <> 'object' then
    raise exception 'Alineación no válida.';
  end if;
  select count(*), count(distinct value) into v_count, v_distinct
    from jsonb_each_text(new.lineup_assignments);
  if v_count = 0 then return new; end if; -- equipo aún en construcción
  if v_count <> 11 then raise exception 'El once titular debe tener exactamente 11 jugadores.'; end if;
  if v_distinct <> 11 then raise exception 'Un jugador no puede ocupar dos puestos.'; end if;
  if new.captain_player_id is null then raise exception 'El capitán es obligatorio.'; end if;
  if not exists (select 1 from jsonb_each_text(new.lineup_assignments)
                  where value = new.captain_player_id::text) then
    raise exception 'El capitán debe estar en el once titular.';
  end if;
  select count(*) into v_owned from public.team_players tp
   where tp.team_id = new.team_id
     and tp.player_id::text in (select value from jsonb_each_text(new.lineup_assignments));
  if v_owned <> 11 then
    raise exception 'Todos los titulares deben pertenecer a tu plantilla.';
  end if;
  return new;
end; $$;
