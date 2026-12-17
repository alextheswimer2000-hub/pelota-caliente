#!/usr/bin/env python3
"""Importa calendarios de fútbol español desde BDFutbol vía RapidAPI.
La clave solo se lee desde BDFUTBOL_RAPIDAPI_KEY y nunca se guarda en los JSON.
Plan Basic RapidAPI: 100 peticiones/mes; el workflow limita cada ejecución.
"""
import json
import os
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

KEY = os.environ.get("BDFUTBOL_RAPIDAPI_KEY", "").strip()
HOST = os.environ.get("BDFUTBOL_RAPIDAPI_HOST", "bdfutbol.p.rapidapi.com").strip()
BASE = f"https://{HOST}/v3"
SEASON = os.environ.get("BDFUTBOL_SEASON", "2026-27")
MAX_CALLS = 25
LIMIT = 50
COMPETITIONS = [
    ("spain-1", "Primera División"),
    ("spain-2", "Segunda División"),
    ("spain-rfef-1", "Primera RFEF"),
    ("spain-rfef-2", "Segunda RFEF"),
    ("spain-cup", "Copa del Rey"),
    ("spain-super-cup", "Supercopa de España"),
]
session = requests.Session()
session.headers.update({
    "X-RapidAPI-Key": KEY,
    "X-RapidAPI-Host": HOST,
    "Accept": "application/json",
})
calls = 0


def get_json(path, params):
    global calls
    if calls >= MAX_CALLS:
        raise RuntimeError(f"Límite de seguridad local alcanzado ({MAX_CALLS} peticiones).")
    response = session.get(BASE + path, params=params, timeout=35)
    calls += 1
    if response.status_code == 429:
        raise RuntimeError("RapidAPI ha indicado que se ha alcanzado el límite de peticiones.")
    response.raise_for_status()
    payload = response.json()
    if isinstance(payload, dict) and payload.get("error"):
        raise RuntimeError(str(payload["error"]))
    return payload


def utc_kickoff(item):
    raw_date = item.get("date")
    if not raw_date:
        return None
    kickoff = item.get("kickoff_time") or "12:00"
    try:
        local = datetime.fromisoformat(f"{raw_date}T{kickoff}").replace(
            tzinfo=ZoneInfo("Europe/Madrid")
        )
        return local.astimezone(ZoneInfo("UTC")).isoformat()
    except (TypeError, ValueError):
        return f"{raw_date}T12:00:00+00:00"


def normalize(item, code, label):
    competition = item.get("competition") or {}
    home = item.get("home") or {}
    away = item.get("away") or {}
    score = item.get("score") or {}
    played = bool(item.get("played"))
    hs = score.get("home") if played else None
    aw = score.get("away") if played else None
    return {
        "id": f"bdf-{item.get('id', '')}",
        "competicion": competition.get("name") or label,
        "codigo_competicion": f"BDF_{code}",
        "tipo_competicion": "Copa" if "cup" in code or "super-cup" in code else "Liga",
        "fecha": utc_kickoff(item),
        "estado": "FINISHED" if played else "SCHEDULED",
        "local": home.get("name") or "Por confirmar",
        "visitante": away.get("name") or "Por confirmar",
        "escudo_local": None,
        "escudo_visitante": None,
        "goles_local": hs,
        "goles_visitante": aw,
        "jornada": item.get("matchday") or item.get("round"),
        "estadio": (item.get("stadium") or {}).get("name", ""),
        "fuente": "BDFutbol",
    }


def extract_rows(payload):
    data = payload.get("data", [])
    if isinstance(data, dict):
        for key in ("matches", "items", "results"):
            if isinstance(data.get(key), list):
                return data[key]
        return []
    return data if isinstance(data, list) else []


def main():
    if not KEY:
        raise RuntimeError("Falta el secreto BDFUTBOL_RAPIDAPI_KEY en GitHub.")
    today = date.today()
    windows = [
        (today - timedelta(days=30), today),
        (today + timedelta(days=1), today + timedelta(days=31)),
    ]
    rows, errors, successful = [], [], []
    seen = set()

    for code, label in COMPETITIONS:
        competition_ok = False
        for start, end in windows:
            page = 1
            while True:
                try:
                    payload = get_json("/matches", {
                        "competition": code,
                        "season": SEASON,
                        "date_from": start.isoformat(),
                        "date_to": end.isoformat(),
                        "page": page,
                        "limit": LIMIT,
                    })
                    batch = extract_rows(payload)
                    for item in batch:
                        normalized = normalize(item, code, label)
                        key = normalized["id"]
                        if key and key not in seen:
                            seen.add(key)
                            rows.append(normalized)
                    competition_ok = True
                    meta = payload.get("meta") or {}
                    pages = int(meta.get("pages") or 1)
                    if page >= pages or not batch:
                        break
                    page += 1
                except Exception as exc:
                    errors.append(f"{label} ({start} a {end}, página {page}): {type(exc).__name__}: {exc}")
                    print(f"AVISO: {errors[-1]}")
                    break
        if competition_ok:
            successful.append(code)

    rows.sort(key=lambda x: x.get("fecha") or "")
    output = {
        "ultima_actualizacion": datetime.now(ZoneInfo("UTC")).isoformat(),
        "proveedor": "BDFutbol vía RapidAPI",
        "temporada": SEASON,
        "competiciones_consultadas": successful,
        "peticiones_realizadas": calls,
        "errores": errors,
        "partidos": rows,
    }
    Path("datos_futbol_espanol.json").write_text(
        json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"BDFutbol: {len(rows)} partidos; {calls} peticiones; {len(successful)} competiciones.")
    if not successful:
        raise RuntimeError("No se pudo consultar ninguna competición española.")


if __name__ == "__main__":
    main()
