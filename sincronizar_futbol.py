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
    if response.status_code == 429:
        time.sleep(max(10, int(response.headers.get("Retry-After", "10"))))
        response = SESSION.get(BASE + path, params=params, timeout=40)
        LAST_CALL = time.monotonic()
    response.raise_for_status()
    return response.json()


def main():
    now = datetime.now(timezone.utc)
    date_from = (now - timedelta(days=35)).date().isoformat()
    date_to = (now + timedelta(days=90)).date().isoformat()
    matches, tables, available = [], [], []
    errors = []

    for code, label, kind in COMPETITIONS:
        try:
            payload = api(f"/competitions/{code}/matches", {
                "dateFrom": date_from, "dateTo": date_to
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
            available.append(code)
        except Exception as exc:
            errors.append(f"{code} partidos: {type(exc).__name__}: {exc}")
            print(f"AVISO {code} partidos: {exc}")

        # Las tablas solo existen para competiciones con formato de liga.
        if kind == "Liga":
            try:
                payload = api(f"/competitions/{code}/standings")
                for group in payload.get("standings", []):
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

    matches.sort(key=lambda x: x.get("fecha") or "")
    updated = now.isoformat()
    matches_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "retraso": "Los datos del plan gratuito pueden llegar con retraso; no es marcador en directo.",
        "competiciones_consultadas": available,
        "errores": errors,
        "partidos": matches
    }
    tables_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "retraso": "Datos sujetos al retraso del plan gratuito.",
        "competiciones_consultadas": available,
        "errores": errors,
        "clasificaciones": tables
    }
    Path("datos_deportivos.json").write_text(
        json.dumps(matches_doc, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    Path("datos_clasificaciones.json").write_text(
        json.dumps(tables_doc, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Partidos guardados: {len(matches)} | Filas de clasificación: {len(tables)}")
    if not matches and not tables:
        raise RuntimeError("La API no devolvió partidos ni clasificaciones; no se considera válida la sincronización.")


if __name__ == "__main__":
    main()
