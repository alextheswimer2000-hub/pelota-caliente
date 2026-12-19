"""Regresiones del sincronizador de la porra (sin red).

Ejecutar: python3 tests/test_sincronizar_porra.py
"""
import os
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import sincronizar_porra as sp  # noqa: E402

NOW = datetime(2026, 12, 19, 16, 0, tzinfo=timezone.utc)


def match(**overrides):
    base = {
        "id": 12345,
        "competicion": "Primera Division",
        "fecha": (NOW + timedelta(days=2)).isoformat().replace("+00:00", "Z"),
        "estado": "TIMED",
        "local": "Real Madrid",
        "visitante": "Sevilla FC",
        "goles_local": None,
        "goles_visitante": None,
    }
    base.update(overrides)
    return base


def test_upcoming_match_without_goals():
    row = sp.to_row(match(goles_local=2, goles_visitante=1), NOW)
    assert row["match_id"] == "12345"
    assert row["status"] == "TIMED"
    # Un marcador antes de finalizar jamás se guarda como resultado.
    assert row["home_goals"] is None and row["away_goals"] is None


def test_finished_match_keeps_result():
    row = sp.to_row(match(
        estado="FINISHED",
        fecha=(NOW - timedelta(days=1)).isoformat(),
        goles_local=3, goles_visitante=1,
    ), NOW)
    assert row["home_goals"] == 3 and row["away_goals"] == 1


def test_finished_without_reliable_score_has_no_goals():
    row = sp.to_row(match(
        estado="FINISHED",
        fecha=(NOW - timedelta(days=1)).isoformat(),
        goles_local=None, goles_visitante=1,
    ), NOW)
    assert row["status"] == "FINISHED"
    assert row["home_goals"] is None and row["away_goals"] is None


def test_filters_competition_window_and_incomplete():
    assert sp.to_row(match(competicion="Championship"), NOW) is None
    assert sp.to_row(match(fecha=(NOW + timedelta(days=30)).isoformat()), NOW) is None
    assert sp.to_row(match(fecha=(NOW - timedelta(days=30)).isoformat()), NOW) is None
    assert sp.to_row(match(local=""), NOW) is None
    assert sp.to_row(match(id=None), NOW) is None
    assert sp.to_row(match(fecha="no-es-fecha"), NOW) is None
    assert sp.to_row("basura", NOW) is None


def test_champions_league_server_name():
    row = sp.to_row(match(competicion="UEFA Champions League"), NOW)
    assert row is not None and row["competition"] == "UEFA Champions League"


def test_build_rows_dedupes_by_id():
    rows = sp.build_rows([match(), match(local="Otro"), match(id=999)], NOW)
    assert [r["match_id"] for r in rows] == ["12345", "999"]
    assert rows[0]["home_team"] == "Otro"


def test_bdf_placeholder_competitions_excluded():
    # Duplicado de LaLiga y Segunda con hora de jornada BDFutbol: fuera,
    # o se podría pronosticar después de jugarse el partido.
    assert sp.to_row(match(competicion="Spanish First Division", id="bdf-1"), NOW) is None
    assert sp.to_row(match(competicion="Spanish Second Division", id="bdf-2"), NOW) is None


if __name__ == "__main__":
    for name, fn in sorted(dict(globals()).items()):
        if name.startswith("test_"):
            fn()
            print(name, "OK")
    print("test_sincronizar_porra.py OK")
