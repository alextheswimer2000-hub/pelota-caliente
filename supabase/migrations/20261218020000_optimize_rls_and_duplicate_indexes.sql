-- Performance audit: reduce per-row auth evaluation, duplicate policies and indexes.
-- Access rules remain unchanged: the public read policies still cover anon/authenticated.
ALTER POLICY "Users read own point wallet" ON public.user_point_wallets USING (user_id = (SELECT auth.uid()));
ALTER POLICY "Owners manage career training weeks" ON public.career_training_weeks
USING (EXISTS (SELECT 1 FROM public.career_saves s WHERE s.id = career_training_weeks.save_id AND s.user_id = (SELECT auth.uid())))
WITH CHECK (EXISTS (SELECT 1 FROM public.career_saves s WHERE s.id = career_training_weeks.save_id AND s.user_id = (SELECT auth.uid())));
ALTER POLICY "Managers can read their transfer history" ON public.fantasy_transfer_history
USING (EXISTS (SELECT 1 FROM public.fantasy_teams t WHERE t.id = fantasy_transfer_history.team_id AND t.user_id = (SELECT auth.uid())));
ALTER POLICY "Managers read own career resources" ON public.career_manager_resources USING (user_id = (SELECT auth.uid()));
ALTER POLICY "Managers read own shop history" ON public.career_manager_shop_history USING (user_id = (SELECT auth.uid()));
ALTER POLICY "Users read own reward wallet" ON public.site_reward_wallets USING (user_id = (SELECT auth.uid()));
-- These authenticated-only policies duplicate public read policies with the same predicate.
DROP POLICY IF EXISTS "career club competitions read" ON public.career_club_competitions;
DROP POLICY IF EXISTS "career clubs read" ON public.career_clubs;
DROP POLICY IF EXISTS "career competitions read" ON public.career_competitions;
DROP POLICY IF EXISTS "career player competitions read" ON public.career_player_competitions;
DROP POLICY IF EXISTS "career player season stats read" ON public.career_player_season_stats;
DROP POLICY IF EXISTS "career players read" ON public.career_players;
-- Retain constraint-backed uniqueness and the canonical competition/season/date index.
DROP INDEX IF EXISTS public.career_clubs_provider_club_id_uidx;
DROP INDEX IF EXISTS public.career_player_match_stats_comp_idx;
