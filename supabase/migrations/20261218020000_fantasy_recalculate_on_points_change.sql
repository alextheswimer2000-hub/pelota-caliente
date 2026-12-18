-- Recalculate Fantasy totals whenever published player points change.
-- Statement-level triggers use transition tables so a bulk import recalculates
-- each affected team only once per INSERT/UPDATE/DELETE statement.

create or replace function public.recalculate_fantasy_points_after_points_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from new_rows n
    join public.team_players tp on tp.player_id = n.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = n.competition_slug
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
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from (
      select player_id, competition_slug from old_rows
      union
      select player_id, competition_slug from new_rows
    ) changed
    join public.team_players tp on tp.player_id = changed.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = changed.competition_slug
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
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from old_rows o
    join public.team_players tp on tp.player_id = o.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = o.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

revoke all on function public.recalculate_fantasy_points_after_points_insert() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_update() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_delete() from public, anon, authenticated;

drop trigger if exists fantasy_points_recalculate_after_insert on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_update on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_delete on public.player_match_points;

create trigger fantasy_points_recalculate_after_insert
after insert on public.player_match_points
referencing new table as new_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_insert();

create trigger fantasy_points_recalculate_after_update
after update on public.player_match_points
referencing old table as old_rows new table as new_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_update();

create trigger fantasy_points_recalculate_after_delete
after delete on public.player_match_points
referencing old table as old_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_delete();

 
-- Índices inversos para los joins por jugador y las ligas del equipo.
create index if not exists team_players_player_id_idx
  on public.team_players(player_id);
create index if not exists league_members_team_id_idx
  on public.league_members(team_id);
