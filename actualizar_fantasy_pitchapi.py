#!/usr/bin/env python3
"""Sincroniza el Fantasy de Pelota Caliente con PitchAPI.

La clave de PitchAPI y la clave de servidor de Supabase solo se leen desde
variables de entorno de GitHub Actions. Nunca se escriben en el repositorio.
"""
from __future__ import annotations

import os
import random
import re
import sys
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from typing import Any

import requests

PITCH_BASE = "https://api.pitchapi.dev/v1"
# Priorizar las dos competiciones europeas que aún no tienen historial
# cargado. Si el proveedor agota la cuota a mitad de ejecución, no se quedan
# otra vez al final de la cola.
COMPETITIONS = {
    "seriea": {"names": ("serie a", "serie a enilive", "italian serie a"), "country": ("italy", "italia"), "country_codes": ("ITA", "IT")},
    "leagueone": {"names": ("league one", "efl league one", "sky bet league one"), "country": ("england", "inglaterra"), "country_codes": ("ENG", "GB")},
    "laliga": {"names": ("laliga", "primera division", "la liga"), "country": ("spain", "españa"), "country_codes": ("ESP", "ES")},
    "premier": {"names": ("premier league",), "country": ("england", "inglaterra"), "country_codes": ("ENG", "GB")},
    "champions": {"names": ("uefa champions league", "champions league"), "country": ("uefa", "europe", ""), "country_codes": ("UEFA", "")},
    "laliga2": {"names": ("laliga2", "laliga hypermotion", "laliga 2", "segunda division", "segunda division española"), "country": ("spain", "españa"), "country_codes": ("ESP", "ES")},
    "championship": {"names": ("championship", "efl championship", "sky bet championship"), "country": ("england", "inglaterra"), "country_codes": ("ENG", "GB")},
    "bundesliga": {"names": ("bundesliga", "1. bundesliga", "1 bundesliga", "german bundesliga"), "country": ("germany", "deutschland", "alemania"), "country_codes": ("GER", "DE")},
    "ligue1": {"names": ("ligue 1", "ligue 1 mcdonald's", "ligue 1 mcdonalds", "french ligue 1"), "country": ("france", "francia"), "country_codes": ("FRA", "FR")},
}
POSITIONS = {
    "goalkeeper": "POR", "goal keeper": "POR", "keeper": "POR", "goalie": "POR",
    "gk": "POR", "portero": "POR", "portera": "POR", "g": "POR",
    "defender": "DEF", "defence": "DEF", "defense": "DEF", "def": "DEF", "df": "DEF",
    "centre-back": "DEF", "center-back": "DEF", "centre back": "DEF", "center back": "DEF",
    "full-back": "DEF", "fullback": "DEF", "left-back": "DEF", "right-back": "DEF",
    "wing-back": "DEF", "wingback": "DEF", "cb": "DEF", "lb": "DEF", "rb": "DEF",
    "lwb": "DEF", "rwb": "DEF", "d": "DEF",
    "midfielder": "MED", "midfield": "MED", "mid": "MED", "central midfield": "MED",
    "defensive midfield": "MED", "attacking midfield": "MED", "cm": "MED", "dm": "MED",
    "am": "MED", "lm": "MED", "rm": "MED", "m": "MED",
    "attacker": "DEL", "forward": "DEL", "striker": "DEL", "centre-forward": "DEL",
    "center-forward": "DEL", "second striker": "DEL", "winger": "DEL",
    "left wing": "DEL", "right wing": "DEL", "cf": "DEL", "st": "DEL",
    "fw": "DEL", "f": "DEL",
}
# PitchAPI player profiles use a separate 1-4 position taxonomy.
# The lineup endpoint uses 0-3 only for substitutes; starter IDs are formation slots.
# IDs observados en fichas PitchAPI y contrastados con perfiles externos:
# 3/4/105/115 = delantero; 85 = centrocampista.
# 24-27 son las categorías generales documentadas en bases de datos de fútbol.
PROFILE_POSITION_IDS = {
    1: "DEF", 2: "MED", 3: "DEL", 11: "POR",
    32: "DEF", 35: "DEF", 37: "DEF", 38: "DEF",
    64: "MED", 66: "MED", 68: "DEF", 71: "DEL", 72: "DEL",
    73: "DEF", 75: "MED", 83: "MED", 84: "MED", 85: "MED",
    87: "DEL", 95: "DEL", 103: "DEL", 104: "DEL",
    105: "DEL", 106: "DEL", 115: "DEL",
}
BENCH_POSITION_IDS = {0: "POR", 1: "DEF", 2: "MED", 3: "DEL"}


def player_name_key(value: Any) -> str:
    raw = unicodedata.normalize("NFKD", text_value(value).casefold())
    return "".join(ch for ch in raw if not unicodedata.combining(ch)).strip()


# Correcciones contrastadas con fichas oficiales y bases de datos de competición
# para roles híbridos que un ID genérico no representa bien.
PLAYER_POSITION_OVERRIDES = {
    "aliou dieng": "MED", "harvey elliott": "MED",
    "jonathan asp jensen": "MED", "riki rodriguez": "MED",
    "johan manzambi": "MED", "mason greenwood": "DEL",
    "mikel oyarzabal": "DEL", "diego gomez": "MED",
    "eberechi eze": "MED", "emiliano buendia": "MED",
    "estevao": "MED", "iliman ndiaye": "DEL",
    "jack clarke": "DEL", "kevin schade": "DEL",
    "maxim de cuyper": "DEF", "omar marmoush": "DEL",
    "yoane wissa": "DEL", "raphinha": "DEL",
    "vinicius junior": "DEL", "gabriel jesus": "DEL",
}


def normalize_profile_position(value: Any) -> str | None:
    if isinstance(value, (int, float)) and int(value) == value:
        return PROFILE_POSITION_IDS.get(int(value))
    if isinstance(value, str):
        numeric = value.strip()
        if numeric.isdigit():
            return PROFILE_POSITION_IDS.get(int(numeric))
        try:
            as_number = float(numeric)
            if as_number.is_integer():
                return PROFILE_POSITION_IDS.get(int(as_number))
        except ValueError:
            pass
    return normalize_position(value)


def normalize_bench_position(value: Any) -> str | None:
    if isinstance(value, (int, float)) and int(value) == value:
        return BENCH_POSITION_IDS.get(int(value))
    if isinstance(value, str) and value.strip().lstrip("-").isdigit():
        return BENCH_POSITION_IDS.get(int(value))
    return normalize_position(value)


class PitchQuotaExhausted(Exception):
    """Cuota diaria de PitchAPI agotada: parar sin gastar más llamadas.

    No hereda de RuntimeError a propósito: los `except RuntimeError` por
    partido/ficha deben dejarla pasar en vez de tragarla y seguir
    intentando el resto de competiciones contra una cuota muerta.
    """


SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "PelotaCalienteFantasy/1.0"})
# PitchAPI publica un límite de 600 peticiones por minuto en el plan gratuito.
# Dejamos margen para no consumir la cuota en ráfagas al sincronizar historiales.
PITCH_MIN_INTERVAL_SECONDS = 0.11
LAST_PITCH_REQUEST_AT = 0.0


def wait_for_pitch_quota() -> None:
    global LAST_PITCH_REQUEST_AT
    elapsed = time.monotonic() - LAST_PITCH_REQUEST_AT
    remaining = PITCH_MIN_INTERVAL_SECONDS - elapsed
    if remaining > 0:
        time.sleep(remaining)
    LAST_PITCH_REQUEST_AT = time.monotonic()


def require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Falta la variable de entorno {name}")
    return value


PITCH_KEY = require_env("PITCHAPI_API_KEY")
SUPABASE_URL = require_env("SUPABASE_URL").rstrip("/")
SUPABASE_KEY = require_env("SUPABASE_SERVICE_ROLE_KEY")


def pitch_get(path: str, params: dict[str, Any] | None = None) -> Any:
    wait_for_pitch_quota()
    response = SESSION.get(
        f"{PITCH_BASE}{path}",
        headers={"X-API-KEY": PITCH_KEY},
        params=params,
        timeout=35,
    )
    if response.status_code == 429:
        try:
            error_payload = response.json().get("error", {})
        except (ValueError, AttributeError):
            error_payload = {}
        error_code = str(error_payload.get("code", "")).upper()
        detail = response.text[:500]
        if error_code == "DAILY_QUOTA_EXCEEDED":
            raise PitchQuotaExhausted(
                f"PitchAPI ha agotado la cuota diaria en {path}. "
                "La sincronización se detiene sin esperar horas; se reintentará "
                f"en la siguiente ventana diaria. Detalle: {detail}"
            )
        wait = int(response.headers.get("Retry-After", "5"))
        if wait > 60:
            raise PitchQuotaExhausted(
                f"PitchAPI devuelve 429 con espera de {wait}s en {path}; "
                "se detiene esta ejecución para no bloquear GitHub Actions."
            )
        print(f"PitchAPI limita temporalmente las peticiones; espero {wait}s.")
        time.sleep(wait)
        wait_for_pitch_quota()
        response = SESSION.get(
            f"{PITCH_BASE}{path}", headers={"X-API-KEY": PITCH_KEY},
            params=params, timeout=35,
        )
    if not response.ok:
        detail = response.text[:500]
        raise RuntimeError(f"PitchAPI {response.status_code} en {path}: {detail}")
    payload = response.json()
    if isinstance(payload, dict) and payload.get("error"):
        raise RuntimeError(f"PitchAPI devolvió error en {path}: {payload['error']}")
    return payload.get("data", payload) if isinstance(payload, dict) else payload


def rows(value: Any, keys: tuple[str, ...]) -> list[dict[str, Any]]:
    if isinstance(value, list):
        return [x for x in value if isinstance(x, dict)]
    if isinstance(value, dict):
        for key in keys:
            candidate = value.get(key)
            if isinstance(candidate, list):
                return [x for x in candidate if isinstance(x, dict)]
    return []


def text_value(value: Any) -> str:
    if isinstance(value, dict):
        for key in ("name", "label", "value", "display_name"):
            if value.get(key) is not None:
                return str(value[key])
    return str(value or "")


def season_start(value: Any) -> int:
    if isinstance(value, dict):
        value = value.get("name") or value.get("label") or value.get("season") or value.get("start")
    match = re.search(r"(20\d{2})", str(value or ""))
    if not match:
        raise RuntimeError(f"No se pudo interpretar la temporada actual: {value!r}")
    return int(match.group(1))


def resolve_competition(catalogue: list[dict[str, Any]], slug: str) -> dict[str, Any]:
    # Elegir la competición principal exacta, nunca una liga juvenil,
    # femenina o una segunda división que comparta parte del nombre.
    candidates = []
    for league in catalogue:
        name = text_value(league.get("name")).casefold().strip()
        country_code = text_value(league.get("country_code")).upper().strip()
        country = text_value(league.get("country")).casefold().strip()
        if slug == "laliga":
            name_ok = name in ("laliga", "la liga", "primera division", "laliga ea sports", "la liga ea sports")
            country_ok = country_code in ("ESP", "ES") or country in ("spain", "españa")
        elif slug == "laliga2":
            name_ok = name in ("laliga2", "laliga hypermotion", "la liga 2", "laliga 2", "segunda division", "segunda division española")
            country_ok = country_code in ("ESP", "ES") or country in ("spain", "españa")
        elif slug == "premier":
            name_ok = name in ("premier league", "english premier league")
            country_ok = country_code in ("ENG", "GB", "GBR") or country in ("england", "inglaterra", "united kingdom", "uk")
        elif slug == "championship":
            name_ok = name in ("championship", "efl championship", "sky bet championship")
            country_ok = country_code in ("ENG", "GB", "GBR") or country in ("england", "inglaterra", "united kingdom", "uk")
        elif slug == "leagueone":
            name_ok = name in ("league one", "efl league one", "sky bet league one")
            country_ok = country_code in ("ENG", "GB", "GBR") or country in ("england", "inglaterra", "united kingdom", "uk")
        elif slug == "bundesliga":
            name_ok = name in ("bundesliga", "1. bundesliga", "1 bundesliga", "german bundesliga")
            country_ok = country_code in ("GER", "DE", "DEU") or country in ("germany", "deutschland", "alemania")
        elif slug == "seriea":
            name_ok = name in ("serie a", "serie a enilive", "italian serie a")
            country_ok = country_code in ("ITA", "IT") or country in ("italy", "italia")
        elif slug == "ligue1":
            name_ok = name in ("ligue 1", "ligue 1 mcdonald's", "ligue 1 mcdonalds", "french ligue 1")
            country_ok = country_code in ("FRA", "FR") or country in ("france", "francia")
        else:
            name_ok = name in ("uefa champions league", "champions league")
            country_ok = country_code == "UEFA" or country_code.startswith("INT") or country in ("uefa", "europe")
        if name_ok and country_ok:
            candidates.append(league)
    if len(candidates) == 1:
        return candidates[0]
    if len(candidates) > 1:
        # Si hay duplicados exactos, preferir el que declare temporada actual.
        candidates.sort(key=lambda x: bool(x.get("season") or x.get("current_season")), reverse=True)
        return candidates[0]
    available = ", ".join(
        f"{text_value(x.get('name'))} [{text_value(x.get('country_code') or x.get('country'))}]"
        for x in catalogue
        if any(term in text_value(x.get("name")).casefold() for term in ("laliga", "la liga", "premier", "champions", "league one", "bundesliga", "serie a", "ligue 1"))
    ) or "ninguna coincidencia relevante"
    raise RuntimeError(
        f"No se ha encontrado la competición principal exacta para {slug}. "
        f"Revisa el catálogo de PitchAPI. Competiciones similares: {available}"
    )


def supabase_request(table: str, method: str = "GET", params: dict[str, str] | None = None,
                     body: Any = None, prefer: str | None = None) -> Any:
    headers = {
        "apikey": SUPABASE_KEY,
        "Content-Type": "application/json",
    }
    if not SUPABASE_KEY.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {SUPABASE_KEY}"
    if prefer:
        headers["Prefer"] = prefer
    response = SESSION.request(
        method, f"{SUPABASE_URL}/rest/v1/{table}",
        headers=headers, params=params, json=body, timeout=45,
    )
    if not response.ok:
        raise RuntimeError(f"Supabase {response.status_code} en {table}: {response.text[:700]}")
    if not response.text.strip():
        return None
    return response.json()


def supabase_upsert_rows(table: str, rows: list[dict[str, Any]],
                         on_conflict: str, batch_size: int = 100) -> None:
    """Upsert por lotes agrupando filas con las mismas claves.

    PostgREST rechaza un lote con claves distintas entre objetos
    (PGRST102 "All object keys must match"). Pasó el 2026-12-19: el pool
    por cupo de posición trajo jugadores sin club conocido, su fila no
    llevaba `club_name` y el upsert de `players` tumbó 7 de 9
    competiciones. Agrupar por claves evita el rechazo sin pisar con
    null el club ya guardado de quien no trae club en esta pasada.
    """
    groups: dict[tuple[str, ...], list[dict[str, Any]]] = {}
    for row in rows:
        groups.setdefault(tuple(sorted(row)), []).append(row)
    for group in groups.values():
        for start in range(0, len(group), batch_size):
            supabase_request(
                table, "POST", {"on_conflict": on_conflict},
                group[start:start + batch_size],
                "resolution=merge-duplicates,return=minimal",
            )


def normalize_position(value: Any) -> str | None:
    if isinstance(value, dict):
        value = value.get("name") or value.get("label") or value.get("value") or value.get("display_name") or value.get("id")
    raw = text_value(value).strip().casefold().replace("_", " ").replace("/", "-")
    if not raw:
        return None
    if raw in POSITIONS:
        return POSITIONS[raw]
    for term, short in POSITIONS.items():
        if len(term) > 1 and term in raw:
            return short
    return None


def number(value: Any) -> float:
    if isinstance(value, dict):
        value = value.get("value")
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(str(value).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def first_stat(stats: dict[str, Any], aliases: tuple[str, ...]) -> tuple[bool, float]:
    # Algunos proveedores envían una clave normalizada a cero y otra alias
    # con el dato real. Conserva la prioridad, pero no deja que ese cero
    # tape una métrica positiva disponible en el mismo registro.
    found = False
    zero_value = 0.0
    for alias in aliases:
        if alias not in stats or stats[alias] is None:
            continue
        value = number(stats[alias])
        if value != 0:
            return True, value
        found = True
        zero_value = value
    return (True, zero_value) if found else (False, 0.0)


def calculate_match_points(position: str | None, stats: dict[str, Any]) -> dict[str, Any] | None:
    """Puntuación conservadora: solo puntúa métricas explícitas recibidas del proveedor."""
    if not isinstance(stats, dict):
        return None
    pos = position or ""
    breakdown: dict[str, float] = {}
    total = 0.0
    has_minutes, minutes = first_stat(stats, ("minutes", "minutes_played", "playing_time", "minutes played", "minute__played"))
    if has_minutes and minutes > 0:
        breakdown["participation"] = 2.0
        total += 2.0
        if minutes >= 60:
            breakdown["minutes_60_plus"] = 1.0
            total += 1.0
    has_goals, goals = first_stat(stats, ("goals", "total_goals", "goal"))
    if has_goals and goals:
        per_goal = {"POR": 6.0, "DEF": 6.0, "MED": 5.0, "DEL": 4.0}.get(pos, 4.0)
        breakdown["goals"] = goals * per_goal
        total += goals * per_goal
    has_assists, assists = first_stat(stats, ("assists", "goal_assist", "goal_assists"))
    if has_assists and assists:
        breakdown["assists"] = assists * 3.0
        total += assists * 3.0
    has_yellow, yellow = first_stat(stats, ("yellow_cards", "yellow_card"))
    if has_yellow and yellow:
        breakdown["yellow_cards"] = yellow * -1.0
        total -= yellow
    has_red, red = first_stat(stats, ("red_cards", "red_card"))
    if has_red and red:
        breakdown["red_cards"] = red * -3.0
        total -= red * 3.0
    has_own, own = first_stat(stats, ("own_goals", "own_goal", "owngoal"))
    if has_own and own:
        breakdown["own_goals"] = own * -2.0
        total -= own * 2.0
    has_saves, saves = first_stat(stats, ("saves", "goalkeeper_saves", "total_saves", "_ave_"))
    if pos == "POR" and has_saves and saves >= 3:
        save_points = float(int(saves // 3))
        breakdown["saves"] = save_points
        total += save_points
    has_penalty_save, penalty_save = first_stat(stats, ("penalty_saves", "penalties_saved"))
    if pos == "POR" and has_penalty_save and penalty_save:
        breakdown["penalty_saves"] = penalty_save * 5.0
        total += penalty_save * 5.0
    has_penalty_miss, penalty_miss = first_stat(stats, ("penalties_missed", "penalty_missed", "missed_penalty"))
    if has_penalty_miss and penalty_miss:
        breakdown["penalties_missed"] = penalty_miss * -2.0
        total -= penalty_miss * 2.0
    has_clean, clean = first_stat(stats, ("clean_sheets", "clean_sheet"))
    if pos in ("POR", "DEF") and has_clean and clean:
        breakdown["clean_sheets"] = clean * 4.0
        total += clean * 4.0
    if not breakdown:
        return None
    breakdown["total"] = round(total, 2)
    return {"points": round(total, 2), "breakdown": breakdown}


def match_round_label(match: dict[str, Any]) -> str:
    for key in ("round_label", "matchweek", "week", "round_name", "round", "stage"):
        value = match.get(key)
        if value is not None and text_value(value).strip():
            label = text_value(value).strip()
            if key in ("matchweek", "week") and label.isdigit():
                return f"Jornada {label}"
            return label[:100]
    stamp = match_timestamp(match)
    return f"Partido {stamp[:10]}" if stamp else f"Partido {str(match.get('id') or 'sin-fecha')}"


def match_timestamp(match: dict[str, Any]) -> str | None:
    for key in ("time_utc", "date", "kickoff_at", "start_time", "datetime"):
        value = match.get(key)
        if not value:
            continue
        if isinstance(value, dict):
            value = value.get("utc") or value.get("date") or value.get("value")
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc).isoformat()
        except (TypeError, ValueError):
            continue
    return None


def collect_player_stats(payload: Any) -> list[dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}

    def walk(obj: Any, team_name: str | None = None) -> None:
        if isinstance(obj, list):
            for child in obj:
                walk(child, team_name)
            return
        if not isinstance(obj, dict):
            return
        local_team = team_name
        team = obj.get("team")
        if isinstance(team, dict):
            local_team = text_value(team.get("name")) or local_team
        player = obj.get("player") if isinstance(obj.get("player"), dict) else obj
        player_id = player.get("id")
        player_name = text_value(player.get("name"))
        team_id = obj.get("team_id") or (team.get("id") if isinstance(team, dict) else None) or player.get("team_id")
        if isinstance(player_id, str) and player_id.startswith("p_") and player_name:
            entry = found.setdefault(player_id, {
                "provider_player_id": player_id,
                "name": player_name,
                "club_name": local_team,
                "position": normalize_profile_position(player.get("position") or player.get("position_id")),
                "team_id": team_id,
                "raw_stats": {},
            })
            if local_team:
                entry["club_name"] = local_team
            if team_id and not entry.get("team_id"):
                entry["team_id"] = team_id
            groups = obj.get("stats") or obj.get("statistics")
            if groups is None:
                groups = [obj.get(k) for k in ("top_stats", "attack", "defense", "duels", "physical_metrics") if obj.get(k) is not None]
            if isinstance(groups, dict):
                groups = [groups]
            if isinstance(groups, list):
                for group in groups:
                    if not isinstance(group, dict):
                        continue
                    group_stats = group.get("stats") or group.get("statistics") or group.get("items") or []
                    if isinstance(group_stats, dict):
                        group_stats = list(group_stats.values())
                    if isinstance(group_stats, list):
                        for stat in group_stats:
                            if not isinstance(stat, dict):
                                continue
                            stat_data = stat.get("stat") if isinstance(stat.get("stat"), dict) else stat
                            key = re.sub(r"[\s\-]+", "_", str(stat.get("key") or stat.get("name") or stat_data.get("key") or "").casefold().strip())
                            if key:
                                entry["raw_stats"][key] = stat_data.get("value")
        for key, child in obj.items():
            if key in ("home", "away") and isinstance(child, dict):
                side_team = child.get("team")
                side_name = text_value(side_team.get("name")) if isinstance(side_team, dict) else local_team
                walk(child, side_name or local_team)
            elif isinstance(child, (dict, list)) and key not in ("stats", "statistics"):
                walk(child, local_team)

    walk(payload)
    return list(found.values())


def collect_lineup_players(payload: Any) -> list[dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    if not isinstance(payload, dict):
        return []
    for side in ("home", "away"):
        data = payload.get(side)
        if not isinstance(data, dict):
            continue
        team_obj = data.get("team")
        team_name = text_value(team_obj.get("name")) if isinstance(team_obj, dict) else ""
        for group in ("starters", "subs", "bench"):
            for item in rows(data.get(group), ("players", "items")):
                player = item.get("player") if isinstance(item.get("player"), dict) else item
                player_id = player.get("id") or player.get("player_id") or item.get("player_id")
                name = text_value(player.get("name") or item.get("name"))
                if not isinstance(player_id, str) or not player_id.startswith("p_") or not name:
                    continue
                found[player_id] = {
                    "provider_player_id": player_id, "name": name,
                    "club_name": team_name,
                    "position": (
                        normalize_profile_position(player.get("position") or item.get("position"))
                        or (normalize_bench_position(item.get("position_id")) if group in ("subs", "bench") else None)
                    ),
                    "raw_stats": {},
                }
    return list(found.values())


def match_team_names(match: dict[str, Any]) -> dict[str, str]:
    result: dict[str, str] = {}
    for key in ("home_team", "away_team", "homeTeam", "awayTeam", "home", "away"):
        team = match.get(key)
        if isinstance(team, dict):
            team_id = team.get("id") or team.get("team_id")
            name = text_value(team.get("name") or team.get("short_name"))
            if team_id and name:
                result[str(team_id)] = name
    for team in rows(match.get("teams"), ("items", "teams")):
        team_id = team.get("id") or team.get("team_id")
        name = text_value(team.get("name"))
        if team_id and name:
            result[str(team_id)] = name
    return result



def match_team_sides(match: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Devuelve los dos equipos exactamente como aparecen en el calendario del proveedor."""
    result: dict[str, dict[str, Any]] = {}
    for side, keys in {
        "home": ("home_team", "homeTeam", "home"),
        "away": ("away_team", "awayTeam", "away"),
    }.items():
        team = next((match.get(key) for key in keys if isinstance(match.get(key), dict)), {})
        team_id = team.get("id") or team.get("team_id")
        team_name = text_value(team.get("name") or team.get("short_name") or team.get("shortName"))
        if team_id and team_name:
            result[side] = {"id": str(team_id), "name": team_name}
    return result


def match_score(match: dict[str, Any], side: str) -> int | None:
    direct = match.get("score_home" if side == "home" else "score_away")
    score = match.get("score")
    if direct is None and isinstance(score, dict):
        direct = score.get("home" if side == "home" else "away")
        if isinstance(direct, dict):
            # No usar "or": un marcador 0 es un valor válido, no un dato ausente.
            if direct.get("total") is not None:
                direct = direct.get("total")
            else:
                direct = direct.get("score")
    try:
        return int(direct) if direct is not None else None
    except (TypeError, ValueError):
        return None


def sync_team_match_stats(slug: str, season_value: Any, finished: list[dict[str, Any]]) -> int:
    """Sincroniza partidos nuevos y refresca los encuentros recientes para recoger correcciones."""
    season_label = str(season_value.get("name") or season_value.get("label") or season_value.get("season") or season_value) if isinstance(season_value, dict) else str(season_value)

    # Registrar automáticamente los clubes que aparecen en el calendario.
    # Así las nuevas competiciones no dejan estadísticas huérfanas en club_id.
    country_by_competition = {
        "laliga": "ESP", "laliga2": "ESP",
        "premier": "ENG", "championship": "ENG", "leagueone": "ENG",
        "bundesliga": "GER", "seriea": "ITA", "ligue1": "FRA",
    }
    team_catalog: dict[str, dict[str, Any]] = {}
    for match in finished:
        sides = match_team_sides(match)
        if len(sides) != 2:
            continue
        for side in ("home", "away"):
            team = sides[side]
            team_id = str(team.get("id") or "")
            team_name = str(team.get("name") or "").strip()
            if team_id and team_name:
                team_catalog[team_id] = {
                    "provider": "pitchapi",
                    "provider_club_id": team_id,
                    "name": team_name,
                    "short_name": team_name,
                    "country_code": country_by_competition.get(slug),
                    "active": True,
                    "source_updated_at": datetime.now(timezone.utc).isoformat(),
                }
    if team_catalog:
        supabase_request(
            "career_clubs", "POST",
            {"on_conflict": "provider,provider_club_id"},
            list(team_catalog.values()),
            "resolution=merge-duplicates,return=minimal",
        )
    club_ids: dict[str, str] = {}
    team_id_list = list(team_catalog)
    for offset in range(0, len(team_id_list), 100):
        batch_ids = team_id_list[offset:offset + 100]
        if not batch_ids:
            continue
        clubs = supabase_request("career_clubs", "GET", {
            "select": "id,provider_club_id",
            "provider": "eq.pitchapi",
            "provider_club_id": f"in.({','.join(batch_ids)})",
            "limit": "1000",
        }) or []
        club_ids.update({
            str(x["provider_club_id"]): x["id"]
            for x in clubs if x.get("provider_club_id")
        })
    club_links = [
        {"club_id": club_id, "competition_slug": slug, "season": season_label}
        for club_id in club_ids.values()
    ]
    if club_links:
        supabase_request(
            "career_club_competitions", "POST",
            {"on_conflict": "club_id,competition_slug,season"},
            club_links,
            "resolution=merge-duplicates,return=minimal",
        )

    # No volver a descargar el historial completo cada noche: consultamos los
    # partidos ya guardados y solo refrescamos los últimos siete días.
    # Paginar expresamente: el límite máximo de filas de PostgREST puede
    # ser inferior a 10.000 aunque se solicite un limit mayor.
    existing: list[dict[str, Any]] = []
    page_size = 1000
    for offset in range(0, 100000, page_size):
        batch = supabase_request("career_club_match_stats", "GET", {
            "select": "provider_match_id,provider_team_id,match_date",
            "provider": "eq.pitchapi",
            "competition_slug": f"eq.{slug}",
            "season": f"eq.{season_label}",
            "limit": str(page_size),
            "offset": str(offset),
        }) or []
        existing.extend(batch)
        if len(batch) < page_size:
            break
    existing_dates: dict[str, set[str]] = {}
    existing_teams: dict[str, set[str]] = {}
    for row in existing:
        match_id = str(row.get("provider_match_id") or "")
        if match_id:
            existing_dates.setdefault(match_id, set()).add(str(row.get("match_date") or ""))
            team_id = str(row.get("provider_team_id") or "")
            if team_id:
                existing_teams.setdefault(match_id, set()).add(team_id)
    refresh_after = (datetime.now(timezone.utc).date()).toordinal() - 7

    saved_rows: list[dict[str, Any]] = []
    skipped = 0
    already_current = 0

    for match in finished:
        match_id = str(match.get("id") or "")
        if not match_id:
            skipped += 1
            continue
        stamp = match_timestamp(match)
        match_date = stamp[:10] if stamp else str(match.get("date") or "")[:10]
        prior_dates = existing_dates.get(match_id, set())
        prior_teams = existing_teams.get(match_id, set())
        if len(prior_teams) >= 2 and len(prior_dates) >= 1 and "" not in prior_dates and match_date:
            try:
                if datetime.strptime(match_date, "%Y-%m-%d").date().toordinal() < refresh_after:
                    already_current += 1
                    continue
            except ValueError:
                pass

        sides = match_team_sides(match)
        if len(sides) != 2:
            skipped += 1
            print(f"Aviso: no se identifican ambos equipos en el partido {match_id}; no se guardan estadísticas incompletas.")
            continue

        team_stats = None
        advanced_stats = None
        try:
            team_stats = pitch_get(f"/matches/{match_id}/stats")
        except (RuntimeError, requests.RequestException) as exc:
            print(f"Aviso: estadísticas de equipo no disponibles para {match_id}: {exc}")
        try:
            advanced_stats = pitch_get(f"/matches/{match_id}/advanced")
        except (RuntimeError, requests.RequestException) as exc:
            print(f"Aviso: analítica avanzada no disponible para {match_id}: {exc}")
        if team_stats is None and advanced_stats is None:
            skipped += 1
            continue

        for index, side in enumerate(("home", "away")):
            own = sides[side]
            opponent = sides["away" if side == "home" else "home"]
            saved_rows.append({
                "provider": "pitchapi",
                "provider_match_id": match_id,
                "provider_team_id": own["id"],
                "club_id": club_ids.get(own["id"]),
                "competition_slug": slug,
                "season": season_label,
                "match_date": match_date or None,
                "round_label": match_round_label(match),
                "team_side": side,
                "team_name": own["name"],
                "opponent_provider_team_id": opponent["id"],
                "opponent_name": opponent["name"],
                "score_for": match_score(match, side),
                "score_against": match_score(match, "away" if side == "home" else "home"),
                "match_status": str(match.get("status") or "finished"),
                "team_stats": {"side": side, "response": team_stats} if team_stats is not None else {},
                "advanced_stats": {
                    "side": side,
                    "side_index": index,
                    "response": advanced_stats,
                } if advanced_stats is not None else {},
                "match_metadata": match,
                "source": "PitchAPI",
                "source_type": "external",
                "source_updated_at": datetime.now(timezone.utc).isoformat(),
            })

    for batch_start in range(0, len(saved_rows), 100):
        supabase_request(
            "career_club_match_stats", "POST",
            {"on_conflict": "provider,provider_match_id,provider_team_id"},
            saved_rows[batch_start:batch_start + 100],
            "resolution=merge-duplicates,return=minimal",
        )
    print(
        f"{slug}: {len(saved_rows)} registros de equipo/partido guardados o actualizados; "
        f"{already_current} partidos ya estaban sincronizados; "
        f"{skipped} partidos sin datos o identificadores completos."
    )
    return len(saved_rows)


def player_profile(player_id: str) -> dict[str, Any]:
    try:
        data = pitch_get(f"/players/{player_id}")
        if isinstance(data, dict) and isinstance(data.get("player"), dict):
            return data["player"]
        return data if isinstance(data, dict) else {}
    except RuntimeError as exc:
        print(f"Aviso: no se pudo recuperar ficha {player_id}: {exc}")
        return {}


def player_price(position: str, stats: dict[str, Any]) -> float:
    base = {"POR": 3.0, "DEF": 4.0, "MED": 5.5, "DEL": 6.5}.get(position, 4.0)
    appearances = number(stats.get("appearances"))
    goals = number(stats.get("goals"))
    assists = number(stats.get("assists"))
    rating = number(stats.get("rating"))
    rating_bonus = max(-1.0, min(2.5, (rating - 6.5) * 0.7)) if rating else 0
    value = base + min(3.0, appearances * 0.035) + min(5.0, goals * 0.28) + min(2.5, assists * 0.18) + rating_bonus
    return round(max(1.0, min(20.0, value)), 2)


# Claves que solo aparecen en las estadísticas de un portero. Sirven para
# rescatar porteros reales cuya posición llega vacía o como casilla de la
# formación (p. ej. Josep Martínez puntuó sin paradas pese a hacer 3).
KEEPER_STAT_KEYS = (
    "saves", "_ave_", "keeper_sweeper", "keeper__weeper", "keeper_high_claim",
    "keeper_diving_save", "keeper_diving__ave", "punches", "punche_",
    "goals_conceded", "goal__conceded",
)


def has_keeper_evidence(raw_stats: Any) -> bool:
    return isinstance(raw_stats, dict) and any(k in raw_stats for k in KEEPER_STAT_KEYS)


# Cupo del pool por posición. El corte anterior (top 50 por partidos/goles/
# asistencias) dejaba fuera a casi todos los porteros y defensas: Premier
# quedó con 0 POR con valor y el equipo aleatorio era imposible.
POOL_QUOTAS = {"POR": 8, "DEF": 20, "MED": 20, "DEL": 16}


def select_player_pool(player_pool, season_totals, quotas=None):
    quotas = quotas or POOL_QUOTAS
    ranked = sorted(
        player_pool.items(),
        key=lambda pair: (
            season_totals.get(pair[0], {}).get("appearances", 0),
            season_totals.get(pair[0], {}).get("minutes", 0),
            season_totals.get(pair[0], {}).get("goals", 0),
            season_totals.get(pair[0], {}).get("assists", 0),
        ),
        reverse=True,
    )
    if len(ranked) <= sum(quotas.values()):
        return dict(ranked)
    chosen: dict[str, dict[str, Any]] = {}
    for position, quota in quotas.items():
        for pid, item in ranked:
            if len([x for x in chosen.values() if x.get("position") == position]) >= quota:
                break
            if item.get("position") == position and pid not in chosen:
                chosen[pid] = item
    for pid, item in ranked:
        if len(chosen) >= sum(quotas.values()):
            break
        chosen.setdefault(pid, item)
    return chosen


def upsert_round_windows(slug: str, windows: dict[str, dict[str, Any]]) -> int:
    """Registra jornadas sin mover nunca su inicio a más tarde ni degradar
    su estado: si el primer partido del día ya empezó, una reejecución solo
    ve los partidos restantes y no debe reabrir el cierre del snapshot."""
    if not windows:
        return 0
    existing = supabase_request("fantasy_rounds", "GET", {
        "select": "round_label,status,starts_at,ends_at",
        "competition_slug": f"eq.{slug}",
    }) or []
    by_label = {x["round_label"]: x for x in existing}
    rows = []
    for label, window in windows.items():
        old = by_label.get(label, {})
        if old.get("status") == "finished" and window.get("status") != "finished":
            continue
        starts = [x for x in (old.get("starts_at"), window.get("starts_at")) if x]
        ends = [x for x in (old.get("ends_at"), window.get("ends_at")) if x]
        status = window.get("status") or "upcoming"
        if old.get("status") == "live" and status == "upcoming":
            status = "live"
        rows.append({
            "competition_slug": slug, "round_label": label,
            "starts_at": min(starts) if starts else None,
            "ends_at": max(ends) if ends else None,
            "status": status,
        })
    for start in range(0, len(rows), 100):
        supabase_request(
            "fantasy_rounds", "POST",
            {"on_conflict": "competition_slug,round_label"},
            rows[start:start + 100],
            "resolution=merge-duplicates,return=minimal",
        )
    return len(rows)


def register_future_rounds(slug: str, upcoming: list, live: list) -> None:
    """Jornadas futuras/en directo antes de procesar jugadores: si la cuota
    del proveedor se agota a mitad, la cuenta atrás y el snapshot no se
    quedan sin jornada. Horizonte 45 días (Champions puede tardar >21)."""
    now = datetime.now(timezone.utc)
    horizon = now + timedelta(days=45)
    windows: dict[str, dict[str, Any]] = {}
    for match, status in [(m, "upcoming") for m in upcoming] + [(m, "live") for m in live]:
        match_start = match_timestamp(match)
        if not match_start:
            continue
        start_dt = datetime.fromisoformat(match_start)
        if status == "upcoming" and not (now < start_dt <= horizon):
            continue
        label = match_round_label(match)
        window = windows.setdefault(label, {"starts_at": None, "ends_at": None, "status": status})
        if status == "live":
            window["status"] = "live"
        end_iso = (start_dt + timedelta(hours=2)).isoformat()
        if not window["starts_at"] or match_start < window["starts_at"]:
            window["starts_at"] = match_start
        if not window["ends_at"] or end_iso > window["ends_at"]:
            window["ends_at"] = end_iso
    count = upsert_round_windows(slug, windows)
    if count:
        print(f"{slug}: {count} jornadas futuras/en directo registradas.")


def sync_competition(slug: str, catalogue: list[dict[str, Any]], today: str) -> None:
    """Sincroniza una competición; un fallo aquí no debe tumbar las demás.

    El 2026-12-19 la Action murió en seriea (primera de la lista) tras
    registrar sus jornadas futuras: las otras ocho competiciones ni se
    intentaron y se quedaron con el horizonte antiguo de 21 días.
    """
    league = resolve_competition(catalogue, slug)
    league_id = league.get("id")
    if not league_id:
        raise RuntimeError(f"PitchAPI no devolvió id para {slug}")
    # El catálogo publica country_code y seasons[]; la ficha individual
    # de la competición aporta la temporada actual en el campo season.
    league_detail = pitch_get(f"/leagues/{league_id}")
    if isinstance(league_detail, dict) and isinstance(league_detail.get("league"), dict):
        league_detail = league_detail["league"]
    season_value = (
        league_detail.get("current_season") or league_detail.get("season") or
        league.get("current_season") or league.get("season")
    ) if isinstance(league_detail, dict) else None
    if not season_value:
        seasons = league.get("seasons") or []
        season_value = seasons[0] if seasons else None
    if not season_value:
        raise RuntimeError(f"PitchAPI no devolvió temporada actual para {slug}")
    season = season_start(season_value)
    print(f"{slug}: {text_value(league.get('name'))} · temporada {season_value} · id {league_id}")
    matches_data = pitch_get(f"/leagues/{league_id}/matches", {"season": str(season_value), "status": "all"})
    matches = rows(matches_data, ("matches", "fixtures", "items", "results"))
    if not matches:
        print(f"Aviso: no hay partidos publicados para {slug}.")
        return

    finished = []
    upcoming = []
    live = []
    for match in matches:
        status = str(match.get("status") or "").casefold()
        if status in ("finished", "ft", "played", "after_extra_time", "after_penalties"):
            finished.append(match)
        elif status in ("not_started", "scheduled", "upcoming"):
            upcoming.append(match)
        elif status in ("live", "in_play", "inplay", "1st_half", "2nd_half",
                        "half_time", "halftime", "extra_time", "penalties"):
            live.append(match)
    finished.sort(key=lambda m: str(m.get("time_utc") or m.get("date") or ""), reverse=True)
    upcoming.sort(key=lambda m: str(m.get("time_utc") or m.get("date") or ""))
    try:
        register_future_rounds(slug, upcoming, live)
    except PitchQuotaExhausted:
        raise
    except Exception as exc:
        print(f"::warning::{slug}: no se pudieron registrar las jornadas futuras: {exc}")
    try:
        sync_team_match_stats(slug, season_value, finished)
    except PitchQuotaExhausted:
        raise
    except Exception as exc:
        print(f"::warning::{slug}: historial de equipos no sincronizado: {exc}")
    player_pool: dict[str, dict[str, Any]] = {}
    season_totals: dict[str, dict[str, Any]] = {}

    # Beta: se usa una muestra reciente y transparente para construir el pool
    # sin consumir cientos de llamadas. Estos acumulados son de los últimos
    # partidos disponibles, no estadísticas completas de temporada.
    recent_matches = finished[:8]
    match_points_pending: list[dict[str, Any]] = []
    round_windows: dict[str, dict[str, str | None]] = {}
    print(f"{slug}: analizando {len(recent_matches)} partidos recientes de {len(finished)} disputados.")
    for match in recent_matches:
        match_id = match.get("id")
        if not match_id:
            continue
        try:
            match_stats = pitch_get(f"/matches/{match_id}/players")
        except RuntimeError as exc:
            print(f"Aviso: estadísticas no disponibles para {match_id}: {exc}")
            continue
        match_label = match_round_label(match)
        match_start = match_timestamp(match)
        window = round_windows.setdefault(match_label, {"starts_at": None, "ends_at": None})
        if match_start:
            end_iso = (datetime.fromisoformat(match_start) + timedelta(hours=2)).isoformat()
            if not window["starts_at"] or match_start < window["starts_at"]:
                window["starts_at"] = match_start
            if not window["ends_at"] or end_iso > window["ends_at"]:
                window["ends_at"] = end_iso
        match_items = collect_player_stats(match_stats)
        # Relacionar el ID de equipo de cada futbolista con los nombres
        # oficiales incluidos en el calendario del mismo encuentro.
        # Nunca asignar un club por intuición ni por coincidencia de nombre.
        match_teams = match_team_names(match)
        for item in match_items:
            team_id = item.get("team_id")
            if team_id and not item.get("club_name"):
                verified_club = match_teams.get(str(team_id))
                if verified_club:
                    item["club_name"] = verified_club
            pid = item["provider_player_id"]
            if has_keeper_evidence(item.get("raw_stats", {})):
                item["position"] = "POR"
            scored = calculate_match_points(item.get("position"), item.get("raw_stats", {}))
            if scored:
                match_points_pending.append({
                    "provider_player_id": pid,
                    "match_provider_id": str(match_id),
                    "round_label": match_label,
                    "points": scored["points"],
                    "breakdown": scored["breakdown"],
                    "is_final": True,
                })
            target = player_pool.setdefault(pid, item.copy())
            if item.get("club_name"):
                target["club_name"] = item["club_name"]
            if item.get("position"):
                target["position"] = item["position"]
            totals = season_totals.setdefault(pid, {
                "appearances": 0, "lineups": 0, "minutes": 0,
                "goals": 0, "assists": 0, "yellow_cards": 0,
                "red_cards": 0, "rating_values": [], "raw_stats": {},
            })
            raw = item.get("raw_stats", {})
            for field, aliases in {
                "minutes": ("minutes", "minutes_played", "playing_time", "minute__played"),
                "goals": ("goals", "total_goals"),
                "assists": ("assists", "goal_assist"),
                "yellow_cards": ("yellow_cards", "yellow_card"),
                "red_cards": ("red_cards", "red_card"),
                "rating": ("rating", "player_rating", "rating_title"),
            }.items():
                val = next((raw[k] for k in aliases if k in raw), None)
                if val is not None:
                    if field == "rating":
                        rating = number(val)
                        if rating:
                            totals["rating_values"].append(rating)
                    else:
                        totals[field] += int(number(val))
            totals["appearances"] += 1
            totals["raw_stats"].update(raw)

    # Las alineaciones de los próximos encuentros amplían el mercado con
    # futbolistas de la competición que todavía no han disputado minutos.
    for match in upcoming[:3]:
        match_id = match.get("id")
        if not match_id:
            continue
        try:
            lineups = pitch_get(f"/matches/{match_id}/lineups")
        except RuntimeError as exc:
            print(f"Aviso: alineación aún no publicada para {match_id}: {exc}")
            continue
        for item in collect_lineup_players(lineups):
            player_pool.setdefault(item["provider_player_id"], item)

    if not player_pool:
        raise RuntimeError(f"No se han encontrado futbolistas reales en {slug}; se cancela para no publicar un mercado vacío.")

    # Selección por cupo de posición: un top global por goles dejaba
    # fuera a porteros y defensas (Premier sin POR, aleatorio imposible).
    for pid, item in player_pool.items():
        if has_keeper_evidence(season_totals.get(pid, {}).get("raw_stats", {})):
            item["position"] = "POR"
    before = len(player_pool)
    player_pool = select_player_pool(player_pool, season_totals)
    if len(player_pool) < before:
        by_position: dict[str, int] = {}
        for item in player_pool.values():
            by_position[item.get("position") or "?"] = by_position.get(item.get("position") or "?", 0) + 1
        print(f"{slug}: selección por posición de {len(player_pool)} jugadores {by_position}.")

    # Completar perfiles, posición y fotografía mediante los IDs estables de PitchAPI.
    player_rows = []
    competition_rows = []
    stats_rows = []
    for profile_index, (pid, item) in enumerate(player_pool.items()):
        profile = player_profile(pid)
        name = text_value(profile.get("name")) or item["name"]
        raw_position = (
            profile.get("position") or profile.get("position_name") or
            profile.get("position_code") or profile.get("role") or
            profile.get("position_id") or item.get("position")
        )
        position = (
            PLAYER_POSITION_OVERRIDES.get(player_name_key(name))
            or ("POR" if has_keeper_evidence(
                season_totals.get(pid, {}).get("raw_stats", {})) else None)
            or normalize_profile_position(raw_position)
            or item.get("position")
        )
        if profile_index < 10:
            print(
                "Diagnóstico de ficha:",
                {"player": item.get("name"), "profile_keys": sorted(profile.keys()),
                 "profile_position": profile.get("position"),
                 "profile_position_id": profile.get("position_id"),
                 "profile_position_id_type": type(profile.get("position_id")).__name__,
                 "item_position": item.get("position"),
                 "item_position_id": item.get("position_id")}
            )
        if not position:
            print(f"Aviso: se omite {item['name']} porque PitchAPI no identifica su posición.")
            continue
        photo = profile.get("image_url") or profile.get("photo_url") or profile.get("image")
        if isinstance(photo, dict):
            photo = photo.get("url") or photo.get("src")
        nationality = profile.get("country") or profile.get("nationality")
        # Usar exclusivamente nombres de club que el proveedor entregue explícitamente.
        profile_team = profile.get("team") or profile.get("club")
        profile_club = ""
        if isinstance(profile_team, dict):
            profile_club = text_value(profile_team.get("name") or profile_team.get("short_name"))
        elif isinstance(profile_team, str):
            profile_club = text_value(profile_team)
        profile_club = (
            text_value(item.get("club_name"))
            or profile_club
            or text_value(profile.get("team_name") or profile.get("club_name"))
        )
        player_row = {
            "provider": "pitchapi", "provider_player_id": pid,
            "name": name, "position": position,
            "photo_url": photo, "nationality": text_value(nationality) or None,
            "active": True, "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        if profile_club:
            player_row["club_name"] = profile_club
        player_rows.append(player_row)
        competition_rows.append({"competition_slug": slug, "provider_player_id": pid})
        total = season_totals.get(pid)
        if total:
            rating_values = total.pop("rating_values", [])
            stats_rows.append({
                "competition_slug": slug, "provider_player_id": pid,
                "season": season, "appearances": total["appearances"],
                "lineups": total["lineups"], "minutes": total["minutes"],
                "rating": round(sum(rating_values) / len(rating_values), 3) if rating_values else None,
                "goals": total["goals"], "assists": total["assists"],
                "yellow_cards": total["yellow_cards"], "red_cards": total["red_cards"],
                "raw_stats": {**total["raw_stats"], "sample_matches": len(recent_matches), "sample_scope": "ultimos_partidos_disponibles"},
            })
    if len(player_rows) < 10:
        raise RuntimeError(f"Solo se han podido validar {len(player_rows)} jugadores de {slug}; no se publicará un mercado incompleto.")

    # Primero upsert de jugadores y después resolvemos sus UUID internos.
    # Agrupado por claves: hay filas sin club_name (ver supabase_upsert_rows).
    supabase_upsert_rows("players", player_rows, "provider,provider_player_id")
    provider_ids = sorted(
        {p["provider_player_id"] for p in player_rows}
        | {p["provider_player_id"] for p in match_points_pending}
    )
    ids = []
    for start in range(0, len(provider_ids), 100):
        batch = provider_ids[start:start + 100]
        ids.extend(supabase_request("players", "GET", {
            "select": "id,provider_player_id", "provider": "eq.pitchapi",
            "provider_player_id": "in.(" + ",".join(batch) + ")",
        }) or [])
    id_map = {p["provider_player_id"]: p["id"] for p in ids}
    competition_rows = [
        {"competition_slug": slug, "player_id": id_map[p["provider_player_id"]]}
        for p in player_rows if p["provider_player_id"] in id_map
    ]
    for start in range(0, len(competition_rows), 100):
        supabase_request("competition_players", "POST", {"on_conflict": "competition_slug,player_id"},
                         competition_rows[start:start + 100], "resolution=merge-duplicates,return=minimal")

    resolved_stats = []
    for stat in stats_rows:
        player_id = id_map.get(stat.pop("provider_player_id", ""))
        if player_id:
            resolved_stats.append({**stat, "player_id": player_id})
    for start in range(0, len(resolved_stats), 100):
        supabase_request("player_season_stats", "POST", {"on_conflict": "competition_slug,player_id,season"},
                         resolved_stats[start:start + 100], "resolution=merge-duplicates,return=minimal")

    # Guardar jornadas y puntos por partido. Solo se escriben métricas explícitas
    # devueltas por PitchAPI; no se fabrican minutos, asistencias ni porterías a cero.
    # Las jornadas futuras/en directo ya se registraron al principio
    # (register_future_rounds); aquí solo se cierran las disputadas,
    # fusionando la ventana sin mover su inicio a más tarde.
    finished_windows = {
        label: {**window, "status": "finished"}
        for label, window in round_windows.items()
    }
    round_rows_count = upsert_round_windows(slug, finished_windows)
    points_rows = []
    for pending in match_points_pending:
        player_id = id_map.get(pending["provider_player_id"])
        if player_id:
            points_rows.append({
                "competition_slug": slug,
                "player_id": player_id,
                "match_provider_id": pending["match_provider_id"],
                "round_label": pending["round_label"],
                "points": pending["points"],
                "breakdown": pending["breakdown"],
                "is_final": True,
            })
    for start in range(0, len(points_rows), 100):
        supabase_request(
            "player_match_points", "POST",
            {"on_conflict": "competition_slug,player_id,match_provider_id"},
            points_rows[start:start + 100],
            "resolution=merge-duplicates,return=minimal",
        )
    supabase_request(
        "rpc/recalculate_fantasy_points", "POST",
        body={"p_competition_slug": slug},
        prefer="return=minimal",
    )
    print(f"{slug}: {round_rows_count} jornadas registradas, {len(points_rows)} puntuaciones guardadas y clasificaciones recalculadas.")

    # Revalorizar el mercado una sola vez al dia por jugador y competicion.
    # Las estadisticas recientes verificadas mueven el valor objetivo; el precio vigente
    # converge gradualmente con un limite maximo del 5% diario.
    existing_values = supabase_request("fantasy_player_market_values", "GET", {
        "select": "player_id,current_value,target_value,daily_change,last_snapshot_day",
        "competition_slug": f"eq.{slug}",
    }) or []
    value_by_player = {str(x["player_id"]): x for x in existing_values}
    current_price_map = {}
    value_rows = []
    history_rows = []
    for player in player_rows:
        player_id = id_map.get(player["provider_player_id"])
        if not player_id:
            continue
        stat = next((x for x in resolved_stats if str(x["player_id"]) == str(player_id)), {})
        target = player_price(player["position"], stat)
        old = value_by_player.get(str(player_id))
        if not old:
            current, previous, change = target, None, 0.0
        elif str(old.get("last_snapshot_day")) >= today:
            current = number(old.get("current_value"))
            previous = old.get("previous_value")
            change = number(old.get("daily_change"))
        else:
            previous = number(old.get("current_value"))
            difference = target - previous
            daily_limit = max(0.10, previous * 0.05)
            movement = max(-daily_limit, min(daily_limit, difference * 0.35))
            current = round(max(1.0, min(30.0, previous + movement)), 2)
            change = round(current - previous, 2)
        current = round(current, 2)
        current_price_map[str(player_id)] = current
        value_rows.append({
            "competition_slug": slug, "player_id": player_id,
            "current_value": current, "previous_value": previous,
            "daily_change": change, "target_value": target,
            "last_snapshot_day": today, "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        history_rows.append({
            "competition_slug": slug, "player_id": player_id,
            "snapshot_day": today, "price": current, "target_price": target,
        })
    for start in range(0, len(value_rows), 100):
        supabase_request("fantasy_player_market_values", "POST",
            {"on_conflict": "competition_slug,player_id"},
            value_rows[start:start + 100], "resolution=merge-duplicates,return=minimal")
    for start in range(0, len(history_rows), 100):
        supabase_request("fantasy_player_price_history", "POST",
            {"on_conflict": "competition_slug,player_id,snapshot_day"},
            history_rows[start:start + 100], "resolution=merge-duplicates,return=minimal")
    print(f"{slug}: {len(value_rows)} valores de mercado revisados; variacion diaria limitada al 5%.")
    # Mercado global compartido: ofertas por posición suficientes para
    # completar una plantilla de 18 (antes solo 10 en total).
    # estimados con la muestra reciente de partidos disponible (no valor real de traspaso). Las ofertas vendidas no se reabren.
    # Cerrar las ofertas del día anterior para que el mercado se renueve.
    supabase_request("market_listings", "PATCH", {
        "competition_slug": f"eq.{slug}", "status": "eq.available",
        "market_day": f"lt.{today}",
    }, {"status": "expired"}, "return=minimal")
    existing = supabase_request("market_listings", "GET", {
        "select": "player_id,status,player:players(position)",
        "competition_slug": f"eq.{slug}",
        "market_day": f"eq.{today}", "status": "in.(available,sold)",
    }) or []
    # El cupo diario cuenta tanto las ofertas activas como las ya vendidas.
    # Así una segunda ejecución no duplica el mercado ni vuelve a ofrecer jugadores.
    for x in existing:
        player = x.get("player") or {}
        x["position"] = player.get("position") if isinstance(player, dict) else None
    already_listed = {x["player_id"] for x in existing}
    available = []
    for p in player_rows:
        player_id = id_map.get(p["provider_player_id"])
        if not player_id or player_id in already_listed:
            continue
        price = current_price_map.get(str(player_id))
        if price is None:
            stat = next((x for x in resolved_stats if str(x["player_id"]) == str(player_id)), {})
            price = player_price(p["position"], stat)
        available.append({"player_id": player_id, "listed_price": price,
                          "position": p.get("position")})
    seed = int(today.replace("-", "")) + sum(ord(ch) for ch in slug)
    random.Random(seed).shuffle(available)
    # Cupo de ofertas DISPONIBLES por posición: once + banquillo con margen
    # para que varios managers puedan completar sus 18. Las ya vendidas hoy
    # no cuentan como disponibles, así el mercado se repone al reejecutar.
    quotas = {"POR": 6, "DEF": 18, "MED": 18, "DEL": 12}
    available_now: dict[str, int] = {}
    for x in existing:
        if x.get("status") == "available":
            pos = x.get("position")
            if pos:
                available_now[pos] = available_now.get(pos, 0) + 1
    offers = []
    for pos, quota in quotas.items():
        need = max(0, quota - available_now.get(pos, 0))
        offers.extend([x for x in available if x.get("position") == pos][:need])
    chosen = {x["player_id"] for x in offers}
    total_target = sum(quotas.values())
    offers.extend([x for x in available if x["player_id"] not in chosen]
                  [:max(0, total_target - len(existing) - len(offers))])
    if offers:
        listings = [{
            "competition_slug": slug, "player_id": x["player_id"],
            "listed_price": x["listed_price"], "market_day": today,
            "status": "available",
        } for x in offers]
        supabase_request("market_listings", "POST",
                         {"on_conflict": "competition_slug,market_day,player_id"},
                         listings, "resolution=merge-duplicates,return=minimal")
    print(f"{slug}: {len(player_rows)} futbolistas, {len(resolved_stats)} fichas de temporada, {len(offers)} nuevas ofertas.")


def main() -> None:
    catalogue_data = pitch_get("/leagues")
    catalogue = rows(catalogue_data, ("leagues", "items", "results"))
    if not catalogue:
        raise RuntimeError("PitchAPI devolvió un catálogo vacío o con un formato no reconocido.")
    today = datetime.now(timezone.utc).date().isoformat()
    completed: list[str] = []
    failures: dict[str, str] = {}
    for slug in COMPETITIONS:
        try:
            sync_competition(slug, catalogue, today)
            completed.append(slug)
        except PitchQuotaExhausted as exc:
            # Sin cuota no tiene sentido gastar llamadas en el resto:
            # se para con lo ya sincronizado y el motivo claro en el log.
            raise PitchQuotaExhausted(
                f"{exc} Competiciones completadas antes de agotar la cuota: "
                f"{', '.join(completed) or 'ninguna'}."
            ) from exc
        except Exception as exc:
            failures[slug] = str(exc)
            print(f"::error::{slug}: sincronización fallida, se sigue con el resto: {exc}")
    print(
        "Sincronización PitchAPI finalizada: "
        f"{len(completed)}/{len(COMPETITIONS)} competiciones completadas "
        f"({', '.join(completed) or 'ninguna'})."
    )
    if failures:
        raise RuntimeError(
            "Competiciones no sincronizadas: "
            + "; ".join(f"{slug}: {error}" for slug, error in failures.items())
        )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise
