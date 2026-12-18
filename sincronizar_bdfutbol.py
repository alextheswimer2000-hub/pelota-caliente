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
BASE = f"https://{HOST}"
SEASON = os.environ.get("BDFUTBOL_SEASON", "2026")
MAX_CALLS = 90
# Las URLs de escudos se aprovechan solo cuando la propia API las incluye.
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


def logo_of(team):
    if not isinstance(team, dict):
        return None
    for key in ("image_url", "logo_url", "crest_url", "crest", "badge", "logo", "image"):
        value = team.get(key)
        if isinstance(value, dict):
            value = value.get("url") or value.get("src")
        if isinstance(value, str) and value.startswith("https://"):
            return value
    return None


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
        "escudo_local": logo_of(home),
        "escudo_visitante": logo_of(away),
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


def supabase_request(table, method="POST", params=None, body=None, prefer=None):
    sb_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    sb_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not sb_url or not sb_key:
        raise RuntimeError("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en GitHub.")
    headers = {"apikey": sb_key, "Content-Type": "application/json"}
    if not sb_key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + sb_key
    if prefer:
        headers["Prefer"] = prefer
    response = requests.request(method, f"{sb_url}/rest/v1/{table}",
                                headers=headers, params=params, json=body, timeout=60)
    if not response.ok:
        raise RuntimeError(f"Supabase {response.status_code} {table}: {response.text[:500]}")
    return response.json() if response.text.strip() else None


def sync_spanish_standings():
    """Publica las tablas oficiales de Primera RFEF (2 grupos) y Segunda RFEF (5 grupos)."""
    configs = [
        ("spain-rfef-1", "Primera RFEF", "primera-rfef", 2),
        ("spain-rfef-2", "Segunda RFEF", "segunda-rfef", 5),
    ]
    published = []
    for code, label, slug_prefix, expected_groups in configs:
        payload = get_json(f"/competitions/{code}/seasons/{SEASON}/standings", {})
        data = payload.get("data") or {}
        groups = data.get("groups") if isinstance(data, dict) else None
        if not isinstance(groups, list) or len(groups) != expected_groups:
            actual = len(groups) if isinstance(groups, list) else 0
            raise RuntimeError(f"{label}: se esperaban {expected_groups} grupos y llegaron {actual}; no se borra nada.")
        season = str(data.get("season") or (payload.get("meta") or {}).get("season") or SEASON)
        for index, group in enumerate(groups, 1):
            standings = group.get("standings") if isinstance(group, dict) else None
            if not isinstance(standings, list) or not standings:
                raise RuntimeError(f"{label} grupo {index}: clasificación vacía; no se publica.")
            group_slug = f"{slug_prefix}-g{index}"
            items = []
            for item in standings:
                club = item.get("club") or {}
                club_name = club.get("name") if isinstance(club, dict) else str(club)
                if not club_name:
                    continue
                gf, ga = int(item.get("goals_for") or 0), int(item.get("goals_against") or 0)
                items.append({
                    "competition_slug": group_slug,
                    "competition_name": f"{label} · Grupo {index}",
                    "season": season,
                    "position": int(item.get("position") or len(items) + 1),
                    "provider_club_id": str(club.get("id")) if isinstance(club, dict) and club.get("id") is not None else None,
                    "club_name": club_name,
                    "club_short_name": club.get("short_name") if isinstance(club, dict) else None,
                    "logo_url": logo_of(club),
                    "played": int(item.get("played") or 0),
                    "won": int(item.get("wins") or 0),
                    "drawn": int(item.get("draws") or 0),
                    "lost": int(item.get("losses") or 0),
                    "goals_for": gf,
                    "goals_against": ga,
                    "goal_difference": int(item.get("goal_difference") if item.get("goal_difference") is not None else gf - ga),
                    "points": int(item.get("points") or 0),
                    "form": "",
                    "source": "BDFutbol API · clasificación oficial",
                    "updated_at": datetime.now(ZoneInfo("UTC")).isoformat(),
                })
            if not items:
                raise RuntimeError(f"{label} grupo {index}: no hay equipos válidos.")
            published.append((group_slug, season, items, f"{label} · Grupo {index}"))
    # Validamos los siete grupos antes de reemplazar cualquier dato existente.
    for slug, season, items, label in published:
        supabase_request("football_standings", "DELETE",
                         {"competition_slug": f"eq.{slug}", "season": f"eq.{season}"})
        for start in range(0, len(items), 100):
            supabase_request("football_standings", "POST",
                             {"on_conflict": "competition_slug,season,club_name"},
                             items[start:start + 100],
                             "resolution=merge-duplicates,return=minimal")
        print(f"CLASIFICACIÓN PUBLICADA: {label}: {len(items)} equipos · {season}.")
    return sum(len(items) for _, _, items, _ in published)


def main():
    if not KEY:
        raise RuntimeError("Falta el secreto BDFUTBOL_RAPIDAPI_KEY en GitHub.")
    calendar_year = int(os.getenv("CALENDAR_YEAR", SEASON))
    year_start = date(calendar_year, 1, 1)
    year_end = date(calendar_year, 12, 31)
    windows = []
    cursor = year_start
    while cursor <= year_end:
        window_end = min(cursor + timedelta(days=30), year_end)
        windows.append((cursor, window_end))
        cursor = window_end + timedelta(days=1)
    print(f"CALENDARIO BDFUTBOL {calendar_year} · {len(windows)} ventanas (máximo 31 días):",
          " | ".join(f"{start.isoformat()} a {end.isoformat()}" for start, end in windows))
    rows, errors, successful = [], [], []
    seen = set()

    quota_limited = False
    try:
        total_standings = sync_spanish_standings()
        print(f"RFEF: {total_standings} equipos publicados en siete grupos.")
    except Exception as exc:
        errors.append(f"Clasificaciones RFEF: {type(exc).__name__}: {exc}")
        print(f"AVISO: {errors[-1]}")
        if "429" in str(exc) or "límite de peticiones" in str(exc).casefold():
            quota_limited = True
    for code, label in COMPETITIONS:
        competition_complete = False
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
                    meta = payload.get("meta") or {}
                    pages = int(meta.get("pages") or 1)
                    if page >= pages or not batch:
                        competition_complete = True
                        break
                    page += 1
                except Exception as exc:
                    errors.append(f"{label} ({start} a {end}, página {page}): {type(exc).__name__}: {exc}")
                    print(f"AVISO: {errors[-1]}")
                    if "429" in str(exc) or "límite de peticiones" in str(exc).casefold():
                        quota_limited = True
                    break
        if competition_complete:
            successful.append(code)
        if quota_limited:
            print("LÍMITE DE LA API: se detiene el resto de consultas para proteger la cuota.")
            break

    # Conserva el calendario anterior cuando una competición no se pudo consultar.
    previous = []
    output_path = Path("datos_futbol_espanol.json")
    if output_path.exists():
        try:
            previous_payload = json.loads(output_path.read_text(encoding="utf-8"))
            previous = previous_payload.get("partidos", []) if isinstance(previous_payload, dict) else []
        except (OSError, json.JSONDecodeError):
            print("AVISO: no se pudo leer el calendario anterior; se conserva el archivo sin sobrescribirlo.")
            raise
    merged = {}
    # El archivo es un histórico acumulado: nunca borramos temporadas anteriores
    # ni partidos que el plan Basic no permita volver a consultar.
    for item in previous:
        code = str(item.get("codigo_competicion") or "").removeprefix("BDF_")
        raw_date = str(item.get("fecha") or "")[:10]
        key = str(item.get("id") or f"{code}:{raw_date}:{item.get('local')}:{item.get('visitante')}")
        merged[key] = item
    for item in rows:
        key = str(item.get("id") or "")
        if key:
            merged[key] = item
    rows = sorted(merged.values(), key=lambda x: x.get("fecha") or "")
    output = {
        "ultima_actualizacion": datetime.now(ZoneInfo("UTC")).isoformat(),
        "proveedor": "BDFutbol vía RapidAPI",
        "temporada": SEASON,
        "anio_calendario_consultado": calendar_year,
        "rango_consultado": {"desde": year_start.isoformat(), "hasta": year_end.isoformat()},
        "competiciones_consultadas": successful,
        "peticiones_realizadas": calls,
        "errores": errors,
        "partidos": rows,
    }
    output_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"BDFutbol: {len(rows)} partidos; {calls} peticiones; {len(successful)} competiciones.")
    if not successful:
        raise RuntimeError("No se pudo consultar ninguna competición española.")


if __name__ == "__main__":
    main()
