-- Validación de banquillo: sin duplicados, sin titulares, de la plantilla, máx 7.
create or replace function public.validate_fantasy_bench()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count integer; v_distinct integer; v_owned integer; v_overlap integer;
begin
  if new.bench_assignments is null or jsonb_typeof(new.bench_assignments) <> 'object' then
    raise exception 'Banquillo no válido.';
  end if;
  select count(*), count(distinct value) into v_count, v_distinct
    from jsonb_each_text(new.bench_assignments);
  if v_count = 0 then return new; end if;
  if v_count > 7 then raise exception 'El banquillo admite máximo 7 suplentes.'; end if;
  if v_distinct <> v_count then raise exception 'Suplente repetido en el banquillo.'; end if;
  select count(*) into v_overlap from jsonb_each_text(new.bench_assignments) b
   where b.value in (select value from jsonb_each_text(coalesce(new.lineup_assignments,'{}'::jsonb)));
  if v_overlap > 0 then raise exception 'Un titular no puede estar también en el banquillo.'; end if;
  select count(*) into v_owned from public.team_players tp
   where tp.team_id = new.team_id
     and tp.player_id::text in (select value from jsonb_each_text(new.bench_assignments));
  if v_owned <> v_count then raise exception 'Los suplentes deben pertenecer a tu plantilla.'; end if;
  return new;
end; $$;
drop trigger if exists fantasy_team_settings_validate_bench on public.fantasy_team_settings;
create trigger fantasy_team_settings_validate_bench
  before insert or update on public.fantasy_team_settings
  for each row execute function public.validate_fantasy_bench();
