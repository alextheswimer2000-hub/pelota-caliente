create table if not exists public.basketball_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  player_name text not null check (char_length(player_name) between 1 and 24),
  mode_seconds smallint not null check (mode_seconds in (30,60,90)),
  score integer not null check (score >= 0 and score <= 400),
  shots integer not null check (shots >= 0 and shots <= mode_seconds * 4),
  made integer not null check (made >= 0 and made <= shots),
  created_at timestamptz not null default now(),
  constraint basketball_score_matches_made check (score = made)
);
create index if not exists basketball_scores_leaderboard_idx
  on public.basketball_scores (mode_seconds, score desc, created_at asc);
alter table public.basketball_scores enable row level security;
drop policy if exists "Anyone can read basketball leaderboards" on public.basketball_scores;
create policy "Anyone can read basketball leaderboards"
  on public.basketball_scores for select to anon, authenticated using (true);
drop policy if exists "Users can submit their own basketball scores" on public.basketball_scores;
create policy "Users can submit their own basketball scores"
  on public.basketball_scores for insert to authenticated
  with check (auth.uid() = user_id and score = made and made <= shots);
