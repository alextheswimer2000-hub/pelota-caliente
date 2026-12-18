-- Lectura pública de datos deportivos de clubes y futbolistas.
-- No contiene perfiles privados de usuarios ni datos de autenticación.
alter table public.career_players enable row level security;
drop policy if exists "public read career players" on public.career_players;
create policy "public read career players"
  on public.career_players for select to anon, authenticated using (true);
grant select on public.career_players to anon, authenticated;

alter table public.career_player_competitions enable row level security;
drop policy if exists "public read career player competitions" on public.career_player_competitions;
create policy "public read career player competitions"
  on public.career_player_competitions for select to anon, authenticated using (true);
grant select on public.career_player_competitions to anon, authenticated;

alter table public.career_player_season_stats enable row level security;
drop policy if exists "public read career player season stats" on public.career_player_season_stats;
create policy "public read career player season stats"
  on public.career_player_season_stats for select to anon, authenticated using (true);
grant select on public.career_player_season_stats to anon, authenticated;

alter table public.career_club_competitions enable row level security;
drop policy if exists "public read career club competitions" on public.career_club_competitions;
create policy "public read career club competitions"
  on public.career_club_competitions for select to anon, authenticated using (true);
grant select on public.career_club_competitions to anon, authenticated;

alter table public.career_competitions enable row level security;
drop policy if exists "public read career competitions" on public.career_competitions;
create policy "public read career competitions"
  on public.career_competitions for select to anon, authenticated using (true);
grant select on public.career_competitions to anon, authenticated;
