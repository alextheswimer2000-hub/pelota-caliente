-- Garantiza una identidad estable por proveedor y equipo.
create unique index if not exists career_clubs_provider_club_id_uidx
  on public.career_clubs(provider, provider_club_id);

-- Backfill de los equipos ya recibidos desde el calendario y sus estadísticas.
insert into public.career_clubs
  (provider, provider_club_id, name, short_name, country_code, active, source_updated_at)
select
  s.provider,
  s.provider_team_id,
  max(s.team_name),
  max(s.team_name),
  case
    when bool_or(s.competition_slug = 'bundesliga') then 'GER'
    when bool_or(s.competition_slug = 'seriea') then 'ITA'
    when bool_or(s.competition_slug = 'ligue1') then 'FRA'
    when bool_or(s.competition_slug in ('laliga', 'laliga2')) then 'ESP'
    when bool_or(s.competition_slug in ('premier', 'championship')) then 'ENG'
    else 'UEFA'
  end,
  true,
  now()
from public.career_club_match_stats s
where s.provider = 'pitchapi'
  and s.provider_team_id is not null
group by s.provider, s.provider_team_id
on conflict (provider, provider_club_id) do update set
  name = excluded.name,
  short_name = coalesce(public.career_clubs.short_name, excluded.short_name),
  country_code = coalesce(public.career_clubs.country_code, excluded.country_code),
  active = true,
  source_updated_at = now();

update public.career_club_match_stats s
set club_id = c.id
from public.career_clubs c
where s.provider = c.provider
  and s.provider = 'pitchapi'
  and c.provider_club_id = s.provider_team_id
  and s.club_id is null;

insert into public.career_club_competitions (club_id, competition_slug, season)
select distinct club_id, competition_slug, season
from public.career_club_match_stats
where club_id is not null
on conflict (club_id, competition_slug, season) do nothing;
