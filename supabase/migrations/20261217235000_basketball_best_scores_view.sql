create or replace view public.basketball_leaderboard
with (security_invoker = true)
as
select distinct on (user_id, mode_seconds)
  user_id, player_name, mode_seconds, score, shots, made, created_at
from public.basketball_scores
order by user_id, mode_seconds, score desc, created_at asc;
grant select on public.basketball_leaderboard to anon, authenticated;
