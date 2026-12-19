#!/usr/bin/env python3
"""Sincroniza partidos y clasificaciones desde Football-Data.org.
El token solo se lee desde el entorno; nunca se escribe en los JSON.
"""
import json
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

TOKEN = os.environ["FOOTBALL_DATA_TOKEN"].strip()
BASE = "https://api.football-data.org/v4"
HEADERS = {"X-Auth-Token": TOKEN, "User-Agent": "PelotaCaliente/1.0"}
# Cobertura incluida en el plan gratuito de football-data.org.
COMPETITIONS = [
    ("PL", "Premier League", "Liga"),
    ("PD", "LaLiga", "Liga"),
    ("CL", "Champions League", "Copa"),
    ("BL1", "Bundesliga", "Liga"),
    ("SA", "Serie A", "Liga"),
    ("FL1", "Ligue 1", "Liga"),
    ("DED", "Eredivisie", "Liga"),
    ("ELC", "Championship", "Liga"),
    ("PPL", "Primeira Liga", "Liga"),
    ("BSA", "Brasileirao", "Liga"),
    ("WC", "Mundial", "Torneo"),
    ("EC", "Eurocopa", "Torneo"),
]
# Torneos de selecciones: solo existen en su año. Consultar WC/EC
# en temporadas sin torneo devolvía 404 en cada ejecución (3
# llamadas y ~19 s de espera por la cadencia de la API, errores
# publicados en los JSON el 2026-12-19).
ANIOS_TORNEO = {"WC": (2026, 2030, 2034), "EC": (2028, 2032, 2036)}


def temporadas_a_consultar(code, seasons):
    """Temporadas con torneo para WC/EC; todas para el resto."""
    if code not in ANIOS_TORNEO:
        return list(seasons)
    return [s for s in seasons if s in ANIOS_TORNEO[code]]


def conservar_tablas_anteriores(tables, previous):
    """Si una liga falla esta pasada, conserva su tabla anterior.

    Antes una pasada parcial publicaba clasificaciones sin esa
    liga hasta la siguiente ejecución (3 h después).
    """
    presentes = {row.get("codigo_competicion") for row in tables}
    return tables + [row for row in previous
                     if row.get("codigo_competicion") not in presentes]


SESSION = requests.Session()
SESSION.headers.update(HEADERS)
LAST_CALL = 0.0


def api(path, params=None):
    global LAST_CALL
    wait = 6.3 - (time.monotonic() - LAST_CALL)
    if wait > 0:
        time.sleep(wait)
    response = SESSION.get(BASE + path, params=params, timeout=40)
    LAST_CALL = time.monotonic()
    # Reintento ante 429 y 5xx transitorios: un solo 502 dejaba la
    # clasificación sin refrescar hasta el siguiente cron (3 h).
    for intento in range(2):
        if response.status_code not in (429, 500, 502, 503, 504):
            break
        espera = max(10, int(response.headers.get("Retry-After", "10"))) \
            if response.status_code == 429 else 10 * (intento + 1)
        time.sleep(espera)
        response = SESSION.get(BASE + path, params=params, timeout=40)
        LAST_CALL = time.monotonic()
    response.raise_for_status()
    return response.json()


def main():
    now = datetime.now(timezone.utc)
    calendar_year = int(os.getenv("CALENDAR_YEAR", str(now.year)))
# Cubre el año natural actual y el siguiente para incluir el tramo completo
    # de la temporada europea (por ejemplo, agosto 2026 a mayo 2027).
    date_from = f"{calendar_year}-01-01"
    date_to = f"{calendar_year + 1}-12-31"
    seasons = (calendar_year - 1, calendar_year)
    print(f"RANGO DE CALENDARIO: {date_from} a {date_to} · temporadas {seasons[0]}/{seasons[1]}")
    matches, tables, available = [], [], []
    errors = []

    for code, label, kind in COMPETITIONS:
        competition_ok = False
        # Un año natural atraviesa dos temporadas deportivas: p. ej. enero-junio
        # pertenece a la temporada iniciada el año anterior y agosto-diciembre a la actual.
        for season_year in temporadas_a_consultar(code, seasons):
            try:
                payload = api(f"/competitions/{code}/matches", {
                    "season": season_year,
                    "dateFrom": date_from,
                    "dateTo": date_to
                })
                for item in payload.get("matches", []):
                    score = item.get("score") or {}
                    full = score.get("fullTime") or {}
                    home = item.get("homeTeam") or {}
                    away = item.get("awayTeam") or {}
                    matches.append({
                        "id": item.get("id"),
                        "competicion": (item.get("competition") or {}).get("name", label),
                        "codigo_competicion": code,
                        "tipo_competicion": kind,
                        "fecha": item.get("utcDate"),
                        "estado": item.get("status"),
                        "local": home.get("name") or home.get("shortName") or "Por confirmar",
                        "visitante": away.get("name") or away.get("shortName") or "Por confirmar",
                        "escudo_local": home.get("crest"),
                        "escudo_visitante": away.get("crest"),
                        "goles_local": full.get("home"),
                        "goles_visitante": full.get("away"),
                        "jornada": item.get("matchday"),
                        "estadio": (item.get("venue") or ""),
                        "fuente": "Football-Data.org"
                    })
                competition_ok = True
            except Exception as exc:
                errors.append(f"{code} temporada {season_year}: {type(exc).__name__}: {exc}")
                print(f"AVISO {code} temporada {season_year}: {exc}")
        if competition_ok:
            available.append(code)

        # Las tablas son actuales; solo existen para competiciones con formato de liga.
        if kind == "Liga":
            try:
                payload = api(f"/competitions/{code}/standings")
                for group in payload.get("standings", []):
                    # Solo la tabla total: si la API añade HOME/AWAY,
                    # mezclarlas duplicaría equipos en el respaldo.
                    if str(group.get("type") or "TOTAL").upper() != "TOTAL":
                        continue
                    for row in group.get("table", []):
                        team = row.get("team") or {}
                        tables.append({
                            "codigo_competicion": code,
                            "competicion": (payload.get("competition") or {}).get("name", label),
                            "temporada": (payload.get("season") or {}).get("startDate", "")[:4],
                            "grupo": group.get("group"),
                            "tipo_tabla": group.get("type"),
                            "posicion": row.get("position"),
                            "equipo": team.get("name") or team.get("shortName"),
                            "escudo": team.get("crest"),
                            "jugados": row.get("playedGames"),
                            "ganados": row.get("won"),
                            "empatados": row.get("draw"),
                            "perdidos": row.get("lost"),
                            "goles_favor": row.get("goalsFor"),
                            "goles_contra": row.get("goalsAgainst"),
                            "diferencia": row.get("goalDifference"),
                            "puntos": row.get("points"),
                            "forma": row.get("form"),
                            "fuente": "Football-Data.org"
                        })
            except Exception as exc:
                errors.append(f"{code} clasificación: {type(exc).__name__}: {exc}")
                print(f"AVISO {code} clasificación: {exc}")

    # Conserva el histórico ya descargado y actualiza por ID los partidos consultados.
    previous_path = Path("datos_deportivos.json")
    if previous_path.exists():
        try:
            previous_payload = json.loads(previous_path.read_text(encoding="utf-8"))
            previous_matches = previous_payload.get("partidos", [])
            merged = {}
            for item in previous_matches + matches:
                key = str(item.get("id") or (
                    f"{item.get('codigo_competicion')}:{item.get('fecha')}:"
                    f"{item.get('local')}:{item.get('visitante')}"
                ))
                merged[key] = item
            matches = list(merged.values())
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Histórico anterior no fusionado: {type(exc).__name__}: {exc}")
            print(f"AVISO: {errors[-1]}")

    matches.sort(key=lambda x: x.get("fecha") or "")
    updated = now.isoformat()
    matches_doc = {
        "ultima_actualizacion": updated,
        "anio_calendario_consultado": calendar_year,
        "temporadas_consultadas": list(seasons),
        "rango_consultado": {"desde": date_from, "hasta": date_to},
        "proveedor": "Football-Data.org",
        "retraso": "Los datos del plan gratuito pueden llegar con retraso; no es marcador en directo.",
        "competiciones_consultadas": available,
        "errores": errors,
        "partidos": matches
    }
    previous_tables_path = Path("datos_clasificaciones.json")
    if previous_tables_path.exists():
        try:
            previous_tables = json.loads(
                previous_tables_path.read_text(encoding="utf-8")
            ).get("clasificaciones", [])
            tables = conservar_tablas_anteriores(tables, previous_tables)
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Tablas anteriores no conservadas: {type(exc).__name__}: {exc}")
            print(f"AVISO: {errors[-1]}")
    tables_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "retraso": "Datos sujetos al retraso del plan gratuito.",
        "competiciones_consultadas": available,
        "errores": errors,
        "clasificaciones": tables
    }
    Path("datos_deportivos.json").write_text(
        json.dumps(matches_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    # Ventana reciente + próximos: el workflow publica datos_proximos.json
    # pero no datos_marcadores.json, así que este archivo es el respaldo
    # ligero que sí se actualiza. Incluye las últimas 36 h (con resultados
    # finales) para que un partido recién acabado no se quede en IN_PLAY
    # congelado en portada/marcadores si SportAPI falla.
    upcoming = []
    excluded_statuses = {"CANCELLED", "POSTPONED", "ABANDONED"}
    for match in matches:
        try:
            kickoff = datetime.fromisoformat(str(match.get("fecha", "")).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if kickoff >= now - timedelta(hours=36) and str(match.get("estado", "")).upper() not in excluded_statuses:
            upcoming.append(match)
    upcoming.sort(key=lambda item: item.get("fecha") or "")
    recent = [m for m in upcoming if str(m.get("fecha", "")) < now.isoformat()][-200:]
    future = [m for m in upcoming if str(m.get("fecha", "")) >= now.isoformat()][:500]
    upcoming_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "total_partidos_disponibles": len(recent) + len(future),
        "partidos": recent + future,
    }
    Path("datos_proximos.json").write_text(
        json.dumps(upcoming_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    # Ventana ligera para marcadores: evita descargar la temporada completa (MB) en el móvil.
    from datetime import timedelta as _td
    _lo, _hi = now - _td(days=14), now + _td(days=21)
    _fields = ["id", "competicion", "fecha", "estado", "local", "visitante",
               "escudo_local", "escudo_visitante", "goles_local", "goles_visitante", "jornada",
               "estadio", "fuente"]
    _slim = {}
    _extra = []
    _spanish = Path("datos_futbol_espanol.json")
    if _spanish.exists():
        try:
            _extra = json.loads(_spanish.read_text(encoding="utf-8")).get("partidos", [])
        except (OSError, json.JSONDecodeError):
            _extra = []
    # Relleno de escudos: la fuente española (BDFutbol) no trae escudos;
    # se completan desde el catálogo Football-Data por nombre normalizado.
    import re as _re, unicodedata as _ud
    def _norm(_s):
        _t = _ud.normalize("NFKD", str(_s or "")).encode("ascii", "ignore").decode().lower()
        _t = _re.sub(r"\b(fc|cf|rcd|rc|ca|cd|ud|sd|club|balompie|futbol|de|la|el|los|las)\b", " ", _t)
        return _re.sub(r"[^a-z0-9]", "", _t)
    _crests = {}
    for _m in matches:
        for _n, _c in ((_m.get("local"), _m.get("escudo_local")), (_m.get("visitante"), _m.get("escudo_visitante"))):
            if _n and _c:
                _crests.setdefault(_norm(_n), _c)
    for _a, _b in (("rayovallecano", "rayovallecanomadrid"), ("deportivoacoruna", "deportivocoruna"),
                   ("betis", "realbetis"), ("espanyol", "espanyolbarcelona")):
        if _a not in _crests and _b in _crests:
            _crests[_a] = _crests[_b]
    for _m in _extra:
        if not _m.get("escudo_local"):
            _m["escudo_local"] = _crests.get(_norm(_m.get("local")))
        if not _m.get("escudo_visitante"):
            _m["escudo_visitante"] = _crests.get(_norm(_m.get("visitante")))
    for _m in matches + _extra:
        try:
            _k = datetime.fromisoformat(str(_m.get("fecha", "")).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if _lo <= _k <= _hi:
            _slim[str(_m.get("id") or (_m.get("fecha"), _m.get("local"), _m.get("visitante")))] = {f: _m.get(f) for f in _fields}
    Path("datos_marcadores.json").write_text(
        json.dumps({"ultima_actualizacion": updated, "ventana_dias": [-14, 21],
                    "partidos": sorted(_slim.values(), key=lambda x: x.get("fecha") or "")},
                   ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    Path("datos_clasificaciones.json").write_text(
        json.dumps(tables_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"Partidos guardados: {len(matches)} | Filas de clasificación: {len(tables)}")
    if not matches and not tables:
        raise RuntimeError("La API no devolvió partidos ni clasificaciones; no se considera válida la sincronización.")


if __name__ == "__main__":
    main()
