-- Modo Carrera: relaciones de futbolistas por competición y trazabilidad de escudos.
alter table public.career_clubs
  add column if not exists logo_source text,
  add column if not exists logo_rights_status text not null default 'unknown'
    check (logo_rights_status in ('unknown','pending','licensed','permission','public_domain'));

create table if not exists public.career_player_competitions (
  player_id uuid not null references public.career_players(id) on delete cascade,
  competition_slug text not null references public.career_competitions(slug) on delete cascade,
  season text not null,
  primary key(player_id,competition_slug,season)
);
alter table public.career_player_competitions enable row level security;
drop policy if exists "career player competitions read" on public.career_player_competitions;
create policy "career player competitions read"
  on public.career_player_competitions for select to authenticated using(true);
grant select on public.career_player_competitions to authenticated;
