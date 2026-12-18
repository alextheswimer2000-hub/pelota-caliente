-- Amplía el historial Fantasy a Bundesliga, Serie A y Ligue 1.
alter table public.competitions
  drop constraint if exists competitions_slug_check;

alter table public.competitions
  add constraint competitions_slug_check
  check (slug = any (array[
    'laliga'::text,
    'laliga2'::text,
    'premier'::text,
    'champions'::text,
    'championship'::text,
    'bundesliga'::text,
    'seriea'::text,
    'ligue1'::text
  ]));

insert into public.competitions (slug, name)
values
  ('bundesliga', 'Bundesliga'),
  ('seriea', 'Serie A'),
  ('ligue1', 'Ligue 1')
on conflict (slug) do update set name = excluded.name;

insert into public.career_competition_data_sources
  (competition_slug, source_key, source_name, source_type, scope, access_status, priority, evidence_url, notes)
values
  ('bundesliga', 'sportec_solutions', 'Sportec Solutions / DFL', 'official',
   'Recogida, almacenamiento, control de calidad y distribución de datos oficiales de partidos de Bundesliga.',
   'access_required', 10,
   'https://media.dfl.de/sites/3/2020/11/DFL-release-29-2020-Sportec-Solutions-DFL-and-Deltatre-continue-to-build-on-partnership.pdf',
   'Proveedor operativo oficial de datos de partido de DFL; se requieren credenciales y licencia para el uso previsto.'),
  ('bundesliga', 'pitchapi', 'PitchAPI', 'external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active', 100,
   'https://pitchapi.dev/docs/matches',
   'Proveedor externo independiente; no presentarlo como fuente oficial de Bundesliga.'),
  ('seriea', 'genius_sports', 'Genius Sports', 'official',
   'Distribución exclusiva de datos oficiales de Serie A para operadores de apuestas; alcance editorial/fantasy sujeto a licencia separada.',
   'access_required', 10,
   'https://investors.geniussports.com/news/announcements/announcements-details/2025/Genius-Sports-Secures-Exclusive-Official-Data-and-Betting-Streaming-Rights-with-Lega-Serie-A-Through-2029-to-Power-Next-Generation-BetVision-Product/default.aspx',
   'Acuerdo anunciado hasta 2028/29 para distribución oficial a sportsbooks. No implica por sí solo licencia general para uso editorial o fantasy.'),
  ('seriea', 'pitchapi', 'PitchAPI', 'external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active', 100,
   'https://pitchapi.dev/docs/matches',
   'Proveedor externo independiente; no presentarlo como fuente oficial de Lega Serie A.'),
  ('ligue1', 'lfp_official_stats', 'Ligue de Football Professionnel (LFP)', 'official',
   'La LFP proporciona estadísticas oficiales colectivas e individuales de partidos de Ligue 1 y Ligue 2 a los clubes.',
   'access_required', 10,
   'https://www.lfp.fr/assets/25_26_Reglement_Competitions_29_07_2024_5055b664e4.pdf',
   'La normativa confirma el suministro de estadísticas oficiales a los clubes; no se presupone API pública ni derecho de reutilización.'),
  ('ligue1', 'pitchapi', 'PitchAPI', 'external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active', 100,
   'https://pitchapi.dev/docs/matches',
   'Proveedor externo independiente; no presentarlo como fuente oficial de LFP.')
on conflict (competition_slug, source_key) do update set
  source_name = excluded.source_name,
  source_type = excluded.source_type,
  scope = excluded.scope,
  access_status = excluded.access_status,
  priority = excluded.priority,
  evidence_url = excluded.evidence_url,
  notes = excluded.notes,
  updated_at = now();
