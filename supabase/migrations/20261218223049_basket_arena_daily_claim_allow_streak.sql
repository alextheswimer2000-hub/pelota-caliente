alter table public.basketball_daily_claims
  drop constraint if exists basketball_daily_claims_challenge_id_check;

alter table public.basketball_daily_claims
  add constraint basketball_daily_claims_challenge_id_check
  check (challenge_id = any (array['scorer','volume','sniper','streak']::text[]));
