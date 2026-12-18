-- Validación en servidor de la alineación Fantasy (auditoría 2026-12-18).
-- Impide alinear a más de 11 jugadores distintos por llamada directa y
-- exige que el capitán forme parte del once cuando hay alineación guardada.
create or replace function public.validate_fantasy_lineup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_distinct integer;
begin
  if new.lineup_assignments is null or jsonb_typeof(new.lineup_assignments) <> 'object' then
    raise exception 'La alineación debe ser un objeto de puestos.';
  end if;
  select count(*), count(distinct value)
    into v_count, v_distinct
    from jsonb_each_text(new.lineup_assignments)
   where value is not null and value <> '';
  if v_count > 11 or v_distinct > 11 then
    raise exception 'La alineación no puede superar los 11 jugadores.';
  end if;
  if v_count <> v_distinct then
    raise exception 'Un jugador no puede ocupar dos puestos.';
  end if;
  if new.captain_player_id is not null and v_count > 0
     and not exists (
       select 1 from jsonb_each_text(new.lineup_assignments)
        where value = new.captain_player_id::text
     ) then
    raise exception 'El capitán debe formar parte del once titular.';
  end if;
  return new;
end;
$$;

drop trigger if exists fantasy_team_settings_validate_lineup on public.fantasy_team_settings;
create trigger fantasy_team_settings_validate_lineup
before insert or update on public.fantasy_team_settings
for each row execute function public.validate_fantasy_lineup();
