-- EFL League One: se sincroniza desde PitchAPI.
-- RFEF: se registra la estructura de competición; API-Football requiere credenciales
-- y verificación de cobertura real antes de activar la sincronización.

alter table public.competitions
  drop constraint if exists competitions_slug_check;

alter table public.competitions
  add constraint competitions_slug_check
  check (slug = any (array[
    'laliga'::text, 'laliga2'::text, 'premier'::text, 'champions'::text,
    'championship'::text, 'bundesliga'::text, 'seriea'::text, 'ligue1'::text,
    'leagueone'::text, 'primera-rfef'::text, 'segunda-rfef'::text
  ]));

insert into public.competitions (slug, name)
values
  ('leagueone', 'EFL League One'),
  ('primera-rfef', 'Primera RFEF'),
  ('segunda-rfef', 'Segunda RFEF')
on conflict (slug) do update set name = excluded.name;

insert into public.career_competitions
  (slug, name, country_code, tier, competition_type, active, provider, provider_competition_id)
values
  ('leagueone', 'EFL League One', 'ENG', 3, 'league', true, 'pitchapi', null),
  ('primera-rfef', 'Primera RFEF', 'ESP', 3, 'league', true, 'api_football', null),
  ('segunda-rfef', 'Segunda RFEF', 'ESP', 4, 'league', true, 'api_football', null)
on conflict (slug) do update set
  name = excluded.name,
  country_code = excluded.country_code,
  tier = excluded.tier,
  competition_type = excluded.competition_type,
  active = true,
  provider = coalesce(public.career_competitions.provider, excluded.provider),
  provider_competition_id = coalesce(public.career_competitions.provider_competition_id, excluded.provider_competition_id);

insert into public.career_competition_data_sources
  (competition_slug, source_key, source_name, source_type, scope, access_status, priority, evidence_url, notes)
values
  ('leagueone', 'efl_official', 'English Football League (EFL)', 'official',
   'Datos oficiales de la competición EFL League One; acceso y derechos de reutilización por confirmar.',
   'access_required', 10, 'https://www.efl.com/',
   'Fuente titular oficial. No se presupone que exista una API pública ni licencia editorial/fantasy.'),
  ('leagueone', 'pitchapi', 'PitchAPI', 'external',
   'Partidos y estadísticas de equipo/jugador de EFL League One como fuente externa.',
   'fallback_active', 100, 'https://pitchapi.dev/docs/leagues',
   'Proveedor externo independiente; usar solo si League One figura en el catálogo activo de PitchAPI.'),
  ('primera-rfef', 'rfef_official', 'Real Federación Española de Fútbol (RFEF)', 'official',
   'Resultados y estadísticas oficiales de Primera Federación; feed/API y derechos de reutilización pendientes de confirmar.',
   'access_required', 10, 'https://rfef.es/',
   'Fuente federativa oficial; no se presupone una API pública.'),
  ('primera-rfef', 'api_football', 'API-Football', 'external',
   'Cobertura externa de Primera División RFEF, grupos 1 a 5 y play-offs, según catálogo público.',
   'access_required', 100, 'https://www.api-football.com/coverage',
   'Requiere API key y verificación de fixtures/estadísticas disponibles por temporada y grupo; proveedor no oficial.'),
  ('segunda-rfef', 'rfef_official', 'Real Federación Española de Fútbol (RFEF)', 'official',
   'Resultados y estadísticas oficiales de Segunda Federación; feed/API y derechos de reutilización pendientes de confirmar.',
   'access_required', 10, 'https://rfef.es/',
   'Fuente federativa oficial; no se presupone una API pública.'),
  ('segunda-rfef', 'api_football', 'API-Football', 'external',
   'Cobertura externa de Segunda División RFEF, grupos 1 a 5 y play-offs, según catálogo público.',
   'access_required', 100, 'https://www.api-football.com/coverage',
   'Requiere API key y verificación de fixtures/estadísticas disponibles por temporada y grupo.')
on conflict (competition_slug, source_key) do update set
  source_name = excluded.source_name,
  source_type = excluded.source_type,
  scope = excluded.scope,
  access_status = excluded.access_status,
  priority = excluded.priority,
  evidence_url = excluded.evidence_url,
  notes = excluded.notes,
  updated_at = now();
