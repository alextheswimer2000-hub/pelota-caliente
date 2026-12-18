revoke insert, update, delete, truncate, references, trigger
on table public.basketball_profiles, public.basketball_scores, public.basketball_runs,
         public.basketball_player_progress, public.basketball_player_badges,
         public.basketball_daily_claims
from anon, authenticated;
