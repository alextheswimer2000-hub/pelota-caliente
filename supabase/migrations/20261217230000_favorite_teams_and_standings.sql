-- Pelota Caliente: equipo favorito y clasificaciones públicas.
alter table public.profiles
  add column if not exists favorite_team_id uuid references public.career_clubs(id) on delete set null;
create index if not exists profiles_favorite_team_id_idx
  on public.profiles (favorite_team_id) where favorite_team_id is not null;
drop policy if exists "public read career clubs" on public.career_clubs;
create policy "public read career clubs" on public.career_clubs
  for select to anon, authenticated using (true);
grant select on public.career_clubs to anon, authenticated;

create table if not exists public.football_standings (
  id bigint generated always as identity primary key,
  competition_slug text not null,
  competition_name text not null,
  season text not null,
  position smallint not null check (position > 0),
  provider_club_id text,
  club_name text not null,
  club_short_name text,
  logo_url text,
  played smallint not null default 0 check (played >= 0),
  won smallint not null default 0 check (won >= 0),
  drawn smallint not null default 0 check (drawn >= 0),
  lost smallint not null default 0 check (lost >= 0),
  goals_for smallint not null default 0 check (goals_for >= 0),
  goals_against smallint not null default 0 check (goals_against >= 0),
  goal_difference smallint not null default 0,
  points smallint not null default 0 check (points >= 0),
  form text,
  source text not null default 'PitchAPI · cálculo desde resultados',
  updated_at timestamptz not null default now(),
  unique (competition_slug, season, club_name)
);
create index if not exists football_standings_comp_season_pos_idx
  on public.football_standings (competition_slug, season, position);
alter table public.football_standings enable row level security;
drop policy if exists "public read football standings" on public.football_standings;
create policy "public read football standings" on public.football_standings
  for select to anon, authenticated using (true);
grant select on public.football_standings to anon, authenticated;
grant all on public.football_standings to service_role;
