CREATE INDEX IF NOT EXISTS idx_career_players_current_club_id ON public.career_players (current_club_id);
CREATE INDEX IF NOT EXISTS idx_career_player_competitions_competition_slug ON public.career_player_competitions (competition_slug);
CREATE INDEX IF NOT EXISTS idx_competition_players_player_id ON public.competition_players (player_id);
CREATE INDEX IF NOT EXISTS idx_fantasy_player_market_values_player_id ON public.fantasy_player_market_values (player_id);
CREATE INDEX IF NOT EXISTS idx_fantasy_player_price_history_player_id ON public.fantasy_player_price_history (player_id);
CREATE INDEX IF NOT EXISTS idx_market_listings_player_id ON public.market_listings (player_id);
CREATE INDEX IF NOT EXISTS idx_player_match_points_player_id ON public.player_match_points (player_id);
CREATE INDEX IF NOT EXISTS idx_player_season_stats_player_id ON public.player_season_stats (player_id);