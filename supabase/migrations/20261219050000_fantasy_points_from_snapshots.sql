-- Paso 2 Fantasy: los puntos se calculan desde el snapshot de cada jornada
-- cuando existe; sin snapshot se mantiene el comportamiento anterior.
-- Al recalcular se congelan automáticamente las jornadas ya empezadas.
create or replace function public.recalculate_fantasy_points(p_competition_slug text default null, p_team_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select id from public.fantasy_rounds
     where starts_at <= now()
       and (p_competition_slug is null or competition_slug = p_competition_slug)
  loop
    perform public.lock_fantasy_round(r.id);
  end loop;

  update public.fantasy_teams t
  set total_points = coalesce((
    select sum(round(
      pmp.points
      * case when coalesce(snap.captain_player_id, s.captain_player_id) = tp.player_id then 1.5 else 1.0 end
      * case
          when coalesce(snap.tactic_style, s.tactic_style) = 'possession' and p.position = 'MED' then 1.05
          when coalesce(snap.tactic_style, s.tactic_style) = 'counter' and p.position = 'DEL' then 1.05
          when coalesce(snap.tactic_style, s.tactic_style) = 'pressing' and p.position in ('MED','DEL') then 1.03
          when coalesce(snap.tactic_style, s.tactic_style) = 'lowblock' and p.position in ('POR','DEF') then 1.05
          else 1.0
        end
      * case coalesce(snap.tactic_intensity, s.tactic_intensity)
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
    left join public.fantasy_rounds fr
      on fr.competition_slug = pmp.competition_slug
     and fr.round_label = pmp.round_label
    left join public.fantasy_round_snapshots snap
      on snap.team_id = t.id and snap.round_id = fr.id
    where tp.team_id = t.id
      and exists (
        select 1
        from jsonb_each_text(coalesce(snap.lineup_assignments, s.lineup_assignments, '{}'::jsonb)) as slot(slot_key, player_id)
        where slot.player_id = tp.player_id::text
      )
  ), 0)
  where (p_competition_slug is null or t.competition_slug = p_competition_slug)
    and (p_team_id is null or t.id = p_team_id);
end;
$$;
