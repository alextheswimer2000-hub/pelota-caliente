create table if not exists public.career_competition_data_sources (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.career_competitions(slug) on delete cascade,
  source_key text not null,
  source_name text not null,
  source_type text not null check (source_type in ('official','external')),
  scope text not null,
  access_status text not null check (access_status in ('identified','access_required','connected','fallback_active','not_public_api')),
  priority integer not null default 100,
  evidence_url text,
  notes text,
  updated_at timestamptz not null default now(),
  constraint career_competition_data_sources_competition_key_unique
    unique (competition_slug, source_key)
);

create index if not exists idx_career_competition_data_sources_priority
  on public.career_competition_data_sources (competition_slug, priority);

alter table public.career_competition_data_sources enable row level security;
drop policy if exists "Public can read competition data sources" on public.career_competition_data_sources;
create policy "Public can read competition data sources"
  on public.career_competition_data_sources
  for select to anon, authenticated using (true);
grant select on public.career_competition_data_sources to anon, authenticated;

insert into public.career_competition_data_sources
  (competition_slug,source_key,source_name,source_type,scope,access_status,priority,evidence_url,notes)
values
  ('laliga','statsperform_opta','Stats Perform / Opta','official',
   'Recogida y distribución de datos oficiales de LaLiga; acuerdo anunciado hasta 2028.',
   'access_required',10,
   'https://www.prnewswire.com/news-releases/laliga-extends-exclusive-official-data-and-streaming-deal-with-stats-perform-until-2028-301607216.html',
   'Proveedor oficial identificado. Se requiere licencia y credenciales para consumir el feed; la relación pública no concede acceso automático.'),
  ('laliga','pitchapi','PitchAPI','external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active',100,
   'https://pitchapi.dev/docs/matches',
   'No afiliada a LaLiga ni a sus clubes. Mostrar siempre como proveedor externo.'),
  ('premier','statsperform_opta_fdc','Stats Perform / Opta vía Football DataCo','official',
   'Datos oficiales de medios e insights de las competiciones Football DataCo, incluida Premier League.',
   'access_required',10,
   'https://www.statsperform.com/insights/expanded-partnership-with-football-dataco/',
   'Proveedor oficial identificado. Se requiere licencia y credenciales para consumir el feed.'),
  ('premier','pitchapi','PitchAPI','external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active',100,
   'https://pitchapi.dev/docs/matches',
   'No afiliada a la Premier League ni a sus clubes. Mostrar siempre como proveedor externo.'),
  ('champions','uefa_rights','UEFA','official',
   'Titular de los derechos de datos y estadísticas de los partidos de UEFA Champions League.',
   'not_public_api',10,
   'https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2026/27/Article-12-Intellectual-property-rights-Online',
   'UEFA declara que los datos y estadísticas de los partidos son de su propiedad exclusiva. No se presupone que exista API pública ni permiso de reutilización.'),
  ('champions','sportradar_uefa','Sportradar','official',
   'Socio oficial de UEFA para derechos de datos de apuestas en competiciones UEFA.',
   'access_required',20,
   'https://www.uefa.com/news-media/news/028f-1b57a80e515c-888a5c28e4bf-1000--uefa-and-sportradar-extend-and-expand-partnership/',
   'El acuerdo publicado menciona datos de apuestas; no se presupone licencia para cualquier uso editorial o fantasy. Confirmar alcance contractual.'),
  ('champions','pitchapi','PitchAPI','external',
   'Estadísticas de partido y analítica avanzada como respaldo externo.',
   'fallback_active',100,
   'https://pitchapi.dev/docs/matches',
   'Proveedor externo independiente; no presentarlo como fuente oficial de UEFA.')
on conflict (competition_slug,source_key) do update set
  source_name=excluded.source_name,
  source_type=excluded.source_type,
  scope=excluded.scope,
  access_status=excluded.access_status,
  priority=excluded.priority,
  evidence_url=excluded.evidence_url,
  notes=excluded.notes,
  updated_at=now();

grant select on public.career_competition_data_sources to anon, authenticated;