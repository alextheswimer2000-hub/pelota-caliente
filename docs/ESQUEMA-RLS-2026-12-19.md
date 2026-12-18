# Esquema Supabase — políticas RLS (snapshot 2026-12-19)

60 políticas en public.

## basketball_daily_claims
- Users can read own basketball daily claims · SELECT · {authenticated}
## basketball_profiles
- Users read own basketball profile · SELECT · {authenticated}
## basketball_runs
- Users can read own basketball runs · SELECT · {authenticated}
## basketball_scores
- Anyone can read basketball leaderboards · SELECT · {anon,authenticated}
## career_club_competitions
- public read career club competitions · SELECT · {anon,authenticated}
## career_club_match_stats
- Public can read career club match stats · SELECT · {anon,authenticated}
## career_clubs
- public read career clubs · SELECT · {anon,authenticated}
## career_competition_data_sources
- Public can read competition data sources · SELECT · {anon,authenticated}
## career_competitions
- public read career competitions · SELECT · {anon,authenticated}
## career_manager_resources
- Managers read own career resources · SELECT · {authenticated}
## career_manager_shop_history
- Managers read own shop history · SELECT · {authenticated}
## career_player_competitions
- public read career player competitions · SELECT · {anon,authenticated}
## career_player_match_stats
- public read career player match stats · SELECT · {anon,authenticated}
## career_player_ratings
- career player ratings read · SELECT · {authenticated}
## career_player_season_stats
- public read career player season stats · SELECT · {anon,authenticated}
## career_players
- public read career players · SELECT · {anon,authenticated}
## career_save_clubs
- career save clubs own · ALL · {authenticated}
## career_save_fixtures
- career save fixtures own · ALL · {authenticated}
## career_save_match_decisions
- career save decisions own · ALL · {authenticated}
## career_save_match_events
- career save events own · ALL · {authenticated}
## career_save_players
- career save players own · ALL · {authenticated}
## career_save_season_history
- career save history own · ALL · {authenticated}
## career_save_tactics
- career save tactics own · ALL · {authenticated}
## career_save_transfer_offers
- career save transfers own · ALL · {authenticated}
## career_saves
- career saves delete own · DELETE · {authenticated}
- career saves insert own · INSERT · {authenticated}
- career saves read own · SELECT · {authenticated}
- career saves update own · UPDATE · {authenticated}
## career_training_weeks
- Owners manage career training weeks · ALL · {public}
## competition_players
- public read competition players · SELECT · {public}
## competitions
- public read competitions · SELECT · {public}
## fantasy_leagues
- create leagues · INSERT · {authenticated}
- read public or joined leagues · SELECT · {authenticated}
## fantasy_player_market_values
- Public can read fantasy market values · SELECT · {anon,authenticated}
## fantasy_player_price_history
- Public can read fantasy player price history · SELECT · {anon,authenticated}
## fantasy_rounds
- public read rounds · SELECT · {public}
## fantasy_team_settings
- Managers insert own fantasy settings · INSERT · {authenticated}
- Managers read own fantasy settings · SELECT · {authenticated}
- Managers update own fantasy settings · UPDATE · {authenticated}
## fantasy_teams
- create own teams · INSERT · {authenticated}
- read own teams · SELECT · {authenticated}
- update own teams · UPDATE · {authenticated}
## fantasy_transfer_history
- Managers can read their transfer history · SELECT · {authenticated}
## football_standings
- public read football standings · SELECT · {anon,authenticated}
## league_members
- read league membership · SELECT · {authenticated}
## live_chat_messages
- Anyone can read live chat · SELECT · {anon,authenticated}
- Signed-in users can post live chat · INSERT · {authenticated}
## market_listings
- public read market · SELECT · {public}
## market_transactions
- read own transactions · SELECT · {authenticated}
## player_match_points
- public read player points · SELECT · {public}
## player_season_stats
- public read player season stats · SELECT · {public}
## players
- public read players · SELECT · {public}
## profile_favorite_teams
- Users can add their favorite teams · INSERT · {authenticated}
- Users can read their favorite teams · SELECT · {authenticated}
- Users can remove their favorite teams · DELETE · {authenticated}
## profiles
- read own profile · SELECT · {authenticated}
- update own profile · UPDATE · {authenticated}
## team_players
- read own team players · SELECT · {authenticated}
## user_point_earnings
- Users read own point earnings · SELECT · {authenticated}
## user_point_wallets
- Users read own point wallet · SELECT · {authenticated}
