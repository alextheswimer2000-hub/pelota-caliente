"""Regresiones Fantasy: porteros en el pool, jornadas futuras y puntuación.

Sin red: importa el pipeline con credenciales ficticias y sustituye
supabase_request por un doble en memoria.
Ejecutar: python3 tests/test_fantasy_porteros.py
"""
import os
import sys
from datetime import datetime, timedelta, timezone

os.environ.setdefault("PITCHAPI_API_KEY", "test")
os.environ.setdefault("SUPABASE_URL", "https://example.invalid")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import actualizar_fantasy_pitchapi as fp  # noqa: E402


def test_pool_quota_keeps_goalkeepers():
    # 100 delanteros con goles no deben expulsar a los 8 porteros del pool
    # (antes: top 50 global -> Premier con 0 POR y aleatorio imposible).
    pool, totals = {}, {}
    for i in range(100):
        pid = f"del{i}"
        pool[pid] = {"provider_player_id": pid, "name": pid, "position": "DEL"}
        totals[pid] = {"appearances": 8, "minutes": 720, "goals": 5, "assists": 2}
    for pos, count in (("POR", 10), ("DEF", 30), ("MED", 30)):
        for i in range(count):
            pid = f"{pos.lower()}{i}"
            pool[pid] = {"provider_player_id": pid, "name": pid, "position": pos}
            totals[pid] = {"appearances": 8, "minutes": 720, "goals": 0, "assists": 0}
    chosen = fp.select_player_pool(pool, totals)
    by_pos = {}
    for item in chosen.values():
        by_pos[item["position"]] = by_pos.get(item["position"], 0) + 1
    assert by_pos == {"POR": 8, "DEF": 20, "MED": 20, "DEL": 16}, by_pos


def test_keeper_evidence_and_scoring():
    assert fp.has_keeper_evidence({"saves": 3, "keeper_sweeper": 1})
    assert fp.has_keeper_evidence({"_ave_": 0, "punche_": 1})
    assert not fp.has_keeper_evidence({"goals": 1, "touches": 40})
    # Portero con 3 paradas: 2 participación + 1 (60') + 1 paradas = 4.
    scored = fp.calculate_match_points(
        "POR", {"minutes_played": 90, "saves": 3})
    assert scored["points"] == 4, scored
    # Claves reales del proveedor: owngoal / missed_penalty.
    scored = fp.calculate_match_points(
        "DEL", {"minutes_played": 90, "owngoal": 1, "missed_penalty": 1})
    assert scored["points"] == 3 - 2 - 2, scored
    # Un alias vacío/cero no debe ocultar la estadística real del proveedor.
    scored = fp.calculate_match_points(
        "POR", {"minutes_played": 90, "saves": 0, "_ave_": 3})
    assert scored["points"] == 4, scored


def test_future_rounds_never_move_start_later():
    calls = []
    day = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
    existing = [{
        "round_label": f"Partido {day}", "status": "upcoming",
        "starts_at": f"{day}T12:30:00+00:00",
        "ends_at": f"{day}T19:30:00+00:00",
    }]

    def fake_request(table, method="GET", params=None, body=None, prefer=None):
        calls.append((table, method, body))
        return existing if method == "GET" else None

    original = fp.supabase_request
    fp.supabase_request = fake_request
    try:
        now = datetime.now(timezone.utc)
        tomorrow = (now + timedelta(days=2)).date().isoformat()
        # Solo queda el partido de las 17:30 de una jornada ya empezada a
        # las 12:30, más una jornada de mañana dentro del horizonte.
        fp.register_future_rounds("premier", [
            {"id": "m1", "time_utc": f"{day}T17:30:00Z"},
            {"id": "m2", "time_utc": f"{tomorrow}T15:00:00Z"},
            {"id": "m3", "time_utc": (now + timedelta(days=90)).isoformat()},
        ], [])
    finally:
        fp.supabase_request = original
    posted = [body for _, method, body in calls if method == "POST"][0]
    by_label = {row["round_label"]: row for row in posted}
    # El inicio no se mueve a las 17:30: el cierre ya pasó a las 12:30.
    assert by_label[f"Partido {day}"]["starts_at"] == f"{day}T12:30:00+00:00"
    assert by_label[f"Partido {day}"]["ends_at"] == f"{day}T19:30:00+00:00"
    assert f"Partido {tomorrow}" in by_label
    assert len(by_label) == 2, by_label  # fuera del horizonte de 45 días


def test_finished_round_not_downgraded():
    posted = []

    def fake_request(table, method="GET", params=None, body=None, prefer=None):
        if method == "GET":
            return [{"round_label": "Partido 2026-12-18", "status": "finished",
                     "starts_at": "2026-12-18T15:00:00+00:00",
                     "ends_at": "2026-12-18T22:00:00+00:00"}]
        posted.extend(body)
        return None

    original = fp.supabase_request
    fp.supabase_request = fake_request
    try:
        count = fp.upsert_round_windows("premier", {
            "Partido 2026-12-18": {
                "starts_at": "2026-12-18T20:00:00+00:00",
                "ends_at": "2026-12-18T22:00:00+00:00", "status": "upcoming"},
        })
    finally:
        fp.supabase_request = original
    assert count == 0 and posted == []


def test_one_competition_failure_does_not_block_the_rest():
    # Regresión 2026-12-19: la Action murió en seriea (primera) y las
    # otras ocho competiciones ni se intentaron.
    attempted = []
    original_get, original_sync = fp.pitch_get, fp.sync_competition
    fp.pitch_get = lambda path, params=None: [{"id": "x"}]

    def fake_sync(slug, catalogue, today):
        attempted.append(slug)
        if slug == "seriea":
            raise RuntimeError("boom seriea")

    fp.sync_competition = fake_sync
    try:
        try:
            fp.main()
            raise AssertionError("main debe señalar la competición fallida")
        except RuntimeError as exc:
            assert "seriea: boom seriea" in str(exc), exc
    finally:
        fp.pitch_get, fp.sync_competition = original_get, original_sync
    assert attempted == list(fp.COMPETITIONS), attempted


def test_quota_exhausted_stops_without_burning_calls():
    attempted = []
    original_get, original_sync = fp.pitch_get, fp.sync_competition
    fp.pitch_get = lambda path, params=None: [{"id": "x"}]

    def fake_sync(slug, catalogue, today):
        attempted.append(slug)
        if slug == "leagueone":
            raise fp.PitchQuotaExhausted("cuota diaria agotada")

    fp.sync_competition = fake_sync
    try:
        try:
            fp.main()
            raise AssertionError("main debe propagar la cuota agotada")
        except fp.PitchQuotaExhausted as exc:
            assert "seriea" in str(exc), exc  # completada antes de parar
    finally:
        fp.pitch_get, fp.sync_competition = original_get, original_sync
    assert attempted == ["seriea", "leagueone"], attempted


def test_upsert_groups_rows_with_different_keys():
    # Regresión 2026-12-19 (PGRST102): filas de players con y sin
    # club_name en el mismo lote tumbaban la competición entera.
    calls = []
    original = fp.supabase_request
    fp.supabase_request = lambda table, method="GET", params=None, body=None, prefer=None: calls.append((table, body))
    try:
        fp.supabase_upsert_rows("players", [
            {"provider_player_id": "p1", "name": "Con club", "club_name": "FC Ejemplo"},
            {"provider_player_id": "p2", "name": "Sin club"},
            {"provider_player_id": "p3", "name": "Otro con club", "club_name": "CD Ejemplo"},
        ], "provider,provider_player_id")
    finally:
        fp.supabase_request = original
    assert len(calls) == 2, calls
    for _, body in calls:
        assert len({tuple(sorted(row)) for row in body}) == 1, body
    assert sum(len(body) for _, body in calls) == 3


if __name__ == "__main__":
    test_pool_quota_keeps_goalkeepers()
    test_keeper_evidence_and_scoring()
    test_future_rounds_never_move_start_later()
    test_finished_round_not_downgraded()
    test_one_competition_failure_does_not_block_the_rest()
    test_quota_exhausted_stops_without_burning_calls()
    test_upsert_groups_rows_with_different_keys()
    print("fantasy-porteros: OK")
