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

-- Initial official club list for Primera RFEF 2026/27 (both groups).
insert into public.career_clubs
  (provider, provider_club_id, name, country_code, active, logo_rights_status)
values
  ('rfef','ad-merida','AD Mérida','ESP',true,'pending'),
  ('rfef','arenas-club','Arenas Club','ESP',true,'pending'),
  ('rfef','athletic-club-b','Athletic Club ''B''','ESP',true,'pending'),
  ('rfef','barakaldo-cf','Barakaldo CF','ESP',true,'pending'),
  ('rfef','cd-coria','CD Coria','ESP',true,'pending'),
  ('rfef','cd-extremadura','CD Extremadura','ESP',true,'pending'),
  ('rfef','cd-lugo','CD Lugo','ESP',true,'pending'),
  ('rfef','cd-mirandes','CD Mirandés','ESP',true,'pending'),
  ('rfef','cp-cacereno','CP Cacereño','ESP',true,'pending'),
  ('rfef','cyd-leonesa','CyD Leonesa','ESP',true,'pending'),
  ('rfef','pontevedra-cf','Pontevedra CF','ESP',true,'pending'),
  ('rfef','racing-club-ferrol','Racing Club Ferrol','ESP',true,'pending'),
  ('rfef','rc-deportivo-fabril','RC Deportivo Fabril','ESP',true,'pending'),
  ('rfef','real-aviles-industrial','Real Avilés Industrial','ESP',true,'pending'),
  ('rfef','real-union-club','Real Unión Club','ESP',true,'pending'),
  ('rfef','sd-ponferradina','SD Ponferradina','ESP',true,'pending'),
  ('rfef','ud-logrones','UD Logroñés','ESP',true,'pending'),
  ('rfef','ud-ourense','UD Ourense','ESP',true,'pending'),
  ('rfef','unionistas-de-salamanca-cf','Unionistas de Salamanca CF','ESP',true,'pending'),
  ('rfef','zamora-cf','Zamora CF','ESP',true,'pending'),
  ('rfef','ad-alcorcon','AD Alcorcón','ESP',true,'pending'),
  ('rfef','aguilas-fc','Águilas FC','ESP',true,'pending'),
  ('rfef','algeciras-cf','Algeciras CF','ESP',true,'pending'),
  ('rfef','antequera-ccf','Antequera CCF','ESP',true,'pending'),
  ('rfef','atletico-madrileno','Atlético Madrileño','ESP',true,'pending'),
  ('rfef','cd-teruel','CD Teruel','ESP',true,'pending'),
  ('rfef','ce-europa','CE Europa','ESP',true,'pending'),
  ('rfef','cf-rayo-majadahonda','CF Rayo Majadahonda','ESP',true,'pending'),
  ('rfef','fc-cartagena','FC Cartagena','ESP',true,'pending'),
  ('rfef','gimnastic-de-tarragona','Gimnàstic de Tarragona','ESP',true,'pending'),
  ('rfef','hercules-de-alicante-cf','Hércules de Alicante CF','ESP',true,'pending'),
  ('rfef','juventud-de-torremolinos-cf','Juventud de Torremolinos CF','ESP',true,'pending'),
  ('rfef','real-jaen-cf','Real Jaén CF','ESP',true,'pending'),
  ('rfef','real-madrid-castilla','Real Madrid Castilla','ESP',true,'pending'),
  ('rfef','real-murcia-cf','Real Murcia CF','ESP',true,'pending'),
  ('rfef','real-zaragoza','Real Zaragoza','ESP',true,'pending'),
  ('rfef','sd-huesca','SD Huesca','ESP',true,'pending'),
  ('rfef','ud-ibiza','UD Ibiza','ESP',true,'pending'),
  ('rfef','ue-sant-andreu','UE Sant Andreu','ESP',true,'pending'),
  ('rfef','villarreal-cf-b','Villarreal CF ''B''','ESP',true,'pending')
on conflict (provider, provider_club_id) do update
set name = excluded.name, country_code = excluded.country_code, active = true;
