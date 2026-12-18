"""Pruebas de contrato para la lectura de partidos de PitchAPI.

No hacen llamadas de red ni necesitan secretos reales.
"""
import os
import unittest

os.environ.setdefault("PITCHAPI_API_KEY", "test-key")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")

import actualizar_fantasy_pitchapi as sync


class CompetitionResolutionTests(unittest.TestCase):
    def test_resolves_laliga_hypermotion_without_matching_primera(self):
        league = {"id": "l_3kyHLd", "name": "LaLiga Hypermotion", "country_code": "ESP"}
        self.assertEqual(sync.resolve_competition([league], "laliga2"), league)

    def test_resolves_catalogue_slug_laliga2(self):
        league = {"id": "l_3kyHLd", "name": "LaLiga2", "country_code": "ESP"}
        self.assertEqual(sync.resolve_competition([league], "laliga2"), league)

    def test_resolves_efl_championship(self):
        league = {"id": "l_4DWyTT", "name": "Championship", "country_code": "ENG"}
        self.assertEqual(sync.resolve_competition([league], "championship"), league)

    def test_resolves_championship_with_gb_country_code(self):
        league = {"id": "l_4DWyTT", "name": "EFL Championship", "country_code": "GB"}
        self.assertEqual(sync.resolve_competition([league], "championship"), league)

    def test_resolves_laliga2_with_es_country_code(self):
        league = {"id": "l_3kyHLd", "name": "LaLiga2", "country_code": "ES"}
        self.assertEqual(sync.resolve_competition([league], "laliga2"), league)

    def test_resolves_efl_league_one(self):
        league = {"id": "l_league_one", "name": "League One", "country_code": "ENG"}
        self.assertEqual(sync.resolve_competition([league], "leagueone"), league)

    def test_resolves_sky_bet_league_one_with_gb_code(self):
        league = {"id": "l_league_one", "name": "Sky Bet League One", "country_code": "GB"}
        self.assertEqual(sync.resolve_competition([league], "leagueone"), league)

    def test_resolves_bundesliga(self):
        league = {"id": "l_3hvsne", "name": "Bundesliga", "country_code": "GER"}
        self.assertEqual(sync.resolve_competition([league], "bundesliga"), league)

    def test_resolves_serie_a(self):
        league = {"id": "l_0ALvwF", "name": "Serie A", "country_code": "ITA"}
        self.assertEqual(sync.resolve_competition([league], "seriea"), league)

    def test_resolves_ligue_1(self):
        league = {"id": "l_3FJFUl", "name": "Ligue 1", "country_code": "FRA"}
        self.assertEqual(sync.resolve_competition([league], "ligue1"), league)


class MatchPayloadTests(unittest.TestCase):
    def setUp(self):
        # Forma documentada por PitchAPI en /matches y /leagues/{id}/matches.
        self.match = {
            "id": "m_B8x2K9",
            "home_team": {"id": "t_9aB2xQ", "name": "Manchester City"},
            "away_team": {"id": "t_2mLp7C", "name": "Manchester United"},
            "date": "2025-11-09",
            "time_utc": "2025-11-09T16:30:00Z",
            "status": "finished",
            "score_home": 3,
            "score_away": 1,
            "round_name": "11",
        }

    def test_reads_documented_home_and_away_team_objects(self):
        self.assertEqual(sync.match_team_sides(self.match), {
            "home": {"id": "t_9aB2xQ", "name": "Manchester City"},
            "away": {"id": "t_2mLp7C", "name": "Manchester United"},
        })

    def test_keeps_provider_ids_as_opaque_strings(self):
        sides = sync.match_team_sides(self.match)
        self.assertEqual(sides["home"]["id"], "t_9aB2xQ")
        self.assertIsInstance(sides["home"]["id"], str)

    def test_reads_home_and_away_scores(self):
        self.assertEqual(sync.match_score(self.match, "home"), 3)
        self.assertEqual(sync.match_score(self.match, "away"), 1)

    def test_reads_nested_score_fallback(self):
        match = {"score": {"home": {"total": 2}, "away": {"score": 0}}}
        self.assertEqual(sync.match_score(match, "home"), 2)
        self.assertEqual(sync.match_score(match, "away"), 0)


    def test_preserves_zero_in_nested_home_score(self):
        match = {"score": {"home": {"total": 0}, "away": {"total": 2}}}
        self.assertEqual(sync.match_score(match, "home"), 0)
        self.assertEqual(sync.match_score(match, "away"), 2)

    def test_preserves_zero_in_nested_away_score(self):
        match = {"score": {"home": {"total": 1}, "away": {"score": 0}}}
        self.assertEqual(sync.match_score(match, "home"), 1)
        self.assertEqual(sync.match_score(match, "away"), 0)

    def test_uses_documented_round_name(self):
        self.assertEqual(sync.match_round_label(self.match), "11")

    def test_uses_real_match_date_when_round_is_missing(self):
        match = {"id": "m_B8x2K9", "date": "2025-11-09"}
        self.assertEqual(sync.match_round_label(match), "Partido 2025-11-09")

    def test_missing_team_does_not_create_a_fake_side(self):
        match = {"home_team": {"id": "t_9aB2xQ", "name": "Manchester City"}}
        self.assertEqual(sync.match_team_sides(match), {
            "home": {"id": "t_9aB2xQ", "name": "Manchester City"}
        })

    def test_reads_documented_utc_timestamp(self):
        self.assertEqual(
            sync.match_timestamp(self.match),
            "2025-11-09T16:30:00+00:00",
        )


if __name__ == "__main__":
    unittest.main()
