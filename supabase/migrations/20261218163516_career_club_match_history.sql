create table if not exists public.career_club_match_stats (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'pitchapi',
  provider_match_id text not null,
  provider_team_id text not null,
  club_id uuid references public.career_clubs(id) on delete set null,
  competition_slug text not null references public.career_competitions(slug) on delete restrict,
  season text not null,
  match_date date,
  round_label text,
  team_side text not null check (team_side in ('home','away')),
  team_name text not null,
  opponent_provider_team_id text,
  opponent_name text,
  score_for integer,
  score_against integer,
  match_status text,
  team_stats jsonb not null default '{}'::jsonb,
  advanced_stats jsonb not null default '{}'::jsonb,
  match_metadata jsonb not null default '{}'::jsonb,
  source text not null default 'PitchAPI',
  source_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint career_club_match_stats_provider_match_team_key
    unique (provider, provider_match_id, provider_team_id)
);

create index if not exists idx_career_club_match_stats_comp_season_date
  on public.career_club_match_stats (competition_slug, season, match_date desc);
create index if not exists idx_career_club_match_stats_club_date
  on public.career_club_match_stats (club_id, match_date desc);
create index if not exists idx_career_club_match_stats_provider_team
  on public.career_club_match_stats (provider, provider_team_id);

alter table public.career_club_match_stats enable row level security;
drop policy if exists "Public can read career club match stats" on public.career_club_match_stats;
create policy "Public can read career club match stats"
  on public.career_club_match_stats
  for select
  to anon, authenticated
  using (true);
grant select on public.career_club_match_stats to anon, authenticated;

create or replace view public.career_club_match_history
with (security_invoker = true)
as
select
  s.id,
  s.provider,
  s.provider_match_id,
  s.provider_team_id,
  s.club_id,
  c.name as club_name,
  c.short_name as club_short_name,
  c.logo_url,
  s.competition_slug,
  co.name as competition_name,
  s.season,
  s.match_date,
  s.round_label,
  s.team_side,
  s.team_name,
  s.opponent_provider_team_id,
  s.opponent_name,
  s.score_for,
  s.score_against,
  s.match_status,
  s.team_stats,
  s.advanced_stats,
  s.match_metadata,
  s.source,
  s.source_updated_at
from public.career_club_match_stats s
left join public.career_clubs c on c.id = s.club_id
left join public.career_competitions co on co.slug = s.competition_slug;

grant select on public.career_club_match_history to anon, authenticated;
