-- Pelota Caliente Fantasy: alineaciones persistentes y cálculo autoritativo de puntos.
create table if not exists public.fantasy_team_settings (
  team_id uuid primary key references public.fantasy_teams(id) on delete cascade,
  formation text not null default '4-4-2'
    check (formation in ('4-4-2','4-3-3','3-5-2','5-3-2','4-2-3-1')),
  lineup_assignments jsonb not null default '{}'::jsonb
    check (jsonb_typeof(lineup_assignments) = 'object'),
  captain_player_id uuid references public.players(id) on delete set null,
  tactic_style text not null default 'balanced'
    check (tactic_style in ('balanced','possession','counter','pressing','lowblock')),
  tactic_intensity text not null default 'normal'
    check (tactic_intensity in ('calm','normal','high')),
  updated_at timestamptz not null default now()
);

alter table public.fantasy_team_settings enable row level security;
drop policy if exists "Managers read own fantasy settings" on public.fantasy_team_settings;
drop policy if exists "Managers insert own fantasy settings" on public.fantasy_team_settings;
drop policy if exists "Managers update own fantasy settings" on public.fantasy_team_settings;
create policy "Managers read own fantasy settings"
  on public.fantasy_team_settings for select to authenticated
  using (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
create policy "Managers insert own fantasy settings"
  on public.fantasy_team_settings for insert to authenticated
  with check (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
create policy "Managers update own fantasy settings"
  on public.fantasy_team_settings for update to authenticated
  using (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
grant select, insert, update on public.fantasy_team_settings to authenticated;
revoke all on public.fantasy_team_settings from anon;

create or replace function public.recalculate_fantasy_points(
  p_competition_slug text default null,
  p_team_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $function$
  update public.fantasy_teams t
  set total_points = coalesce((
    select sum(round(
      pmp.points
      * case when s.captain_player_id = tp.player_id then 1.5 else 1.0 end
      * case
          when s.tactic_style = 'possession' and p.position = 'MED' then 1.05
          when s.tactic_style = 'counter' and p.position = 'DEL' then 1.05
          when s.tactic_style = 'pressing' and p.position in ('MED','DEL') then 1.03
          when s.tactic_style = 'lowblock' and p.position in ('POR','DEF') then 1.05
          else 1.0
        end
      * case s.tactic_intensity
          when 'high' then 1.02
          when 'calm' then 0.98
          else 1.0
        end
    , 2))
    from public.team_players tp
    join public.players p on p.id = tp.player_id
    join public.player_match_points pmp
      on pmp.player_id = tp.player_id
     and pmp.competition_slug = t.competition_slug
     and pmp.is_final = true
    left join public.fantasy_team_settings s on s.team_id = t.id
    where tp.team_id = t.id
      and exists (
        select 1
        from jsonb_each_text(coalesce(s.lineup_assignments, '{}'::jsonb)) as slot(slot_key, player_id)
        where slot.player_id = tp.player_id::text
      )
  ), 0),
  updated_at = now()
  where (p_competition_slug is null or t.competition_slug = p_competition_slug)
    and (p_team_id is null or t.id = p_team_id);
$function$;

revoke all on function public.recalculate_fantasy_points(text, uuid) from public, anon, authenticated;
grant execute on function public.recalculate_fantasy_points(text, uuid) to service_role;

create or replace function public.recalculate_fantasy_points_on_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_team_id uuid;
begin
  if tg_op = 'DELETE' then
    target_team_id := old.team_id;
  else
    target_team_id := new.team_id;
  end if;
  perform public.recalculate_fantasy_points(null, target_team_id);
  return null;
end;
$function$;

revoke all on function public.recalculate_fantasy_points_on_team_change() from public, anon, authenticated;

drop trigger if exists fantasy_settings_recalculate_points on public.fantasy_team_settings;
create trigger fantasy_settings_recalculate_points
after insert or update or delete on public.fantasy_team_settings
for each row execute function public.recalculate_fantasy_points_on_team_change();

drop trigger if exists fantasy_roster_recalculate_points on public.team_players;
create trigger fantasy_roster_recalculate_points
after insert or update or delete on public.team_players
for each row execute function public.recalculate_fantasy_points_on_team_change();

comment on table public.fantasy_team_settings is
  'Alineación, capitán y plan táctico persistentes por equipo y competición.';
comment on function public.recalculate_fantasy_points(text, uuid) is
  'Recalcula puntos oficiales del equipo usando partidos finalizados, once titular, capitán y bonus táctico.';
