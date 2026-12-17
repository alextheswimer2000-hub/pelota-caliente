-- Estadísticas reales agregadas por jugador, competición y temporada desde PitchAPI.
create table if not exists public.career_player_season_stats (
  player_id uuid not null references public.career_players(id) on delete cascade,
  competition_slug text not null references public.career_competitions(slug) on delete cascade,
  season text not null,
  appearances integer not null default 0 check (appearances >= 0),
  minutes integer not null default 0 check (minutes >= 0),
  goals integer not null default 0 check (goals >= 0),
  assists integer not null default 0 check (assists >= 0),
  expected_goals numeric(10,3),
  expected_assists numeric(10,3),
  average_rating numeric(5,2),
  raw_totals jsonb not null default '{}'::jsonb,
  source text not null default 'PitchAPI',
  source_updated_at timestamptz not null default now(),
  primary key (player_id, competition_slug, season)
);
create index if not exists career_player_season_stats_comp_idx
  on public.career_player_season_stats(competition_slug, season, goals desc);
alter table public.career_player_season_stats enable row level security;
drop policy if exists "career player season stats read" on public.career_player_season_stats;
create policy "career player season stats read"
  on public.career_player_season_stats for select to authenticated using (true);
grant select on public.career_player_season_stats to authenticated;
