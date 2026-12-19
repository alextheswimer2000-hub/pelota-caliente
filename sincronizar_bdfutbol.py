#!/usr/bin/env python3
"""Importa calendarios de fútbol español desde BDFutbol vía RapidAPI.
La clave solo se lee desde BDFUTBOL_RAPIDAPI_KEY y nunca se guarda en los JSON.
Plan Basic RapidAPI: 100 peticiones/mes; el workflow limita cada ejecución.
"""
import json
import os
import re
import time
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

KEY = os.environ.get("BDFUTBOL_RAPIDAPI_KEY", "").strip()
HOST = os.environ.get("BDFUTBOL_RAPIDAPI_HOST", "bdfutbol.p.rapidapi.com").strip()
BASE = f"https://{HOST}"
SEASON = os.environ.get("BDFUTBOL_SEASON", "2026")
# Tope por ejecución: una pasada completa usa ~24 llamadas (19 de partidos
# el 2026-12-18 + 5 de RFEF). 40 protege la cuota Basic (100/mes) de una
# paginación inesperada sin cortar la pasada normal.
MAX_CALLS = 40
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
    return sum(len(items) for _, _, items, _ in published), published


# Nombres de BDFutbol -> nombre ya existente en career_clubs (clubes semilla
# de Primera RFEF). Lista cerrada y verificada a mano: NO se hace matching
# difuso quitando prefijos, porque eso confunde clubes distintos de la misma
# ciudad (p. ej. SD Logroñés != UD Logroñés, Ourense CF != UD Ourense).
RFEF_CLUB_ALIASES = {
    # Los cuatro que faltaban en la tanda A (126/130): sin ellos, al
    # volver la cuota BDFutbol se crearían clubes duplicados en vez
    # de reutilizar la ficha existente. Misma lista cerrada de 34
    # que clasificaciones.html, equipo.html y
    # sincronizar_clasificaciones.py; el test los exige idénticos.
    "Barça Atlètic": "Barcelona Atlètic",
    "C. A. Osasuna Promesas": "Osasuna B",
    'U. D. Logroñés "B"': "UD Logroñés B",
    "Atlético Albacete": "Albacete B",
    "Lugo": "CD Lugo", "Bilbao Athletic": "Athletic Club 'B'",
    "Avilés Industrial": "Real Avilés Industrial", "Mérida AD": "AD Mérida",
    "Real Unión": "Real Unión Club", "Mirandés": "CD Mirandés",
    "Pontevedra": "Pontevedra CF", "Ponferradina": "SD Ponferradina",
    "Racing de Ferrol": "Racing Club Ferrol", "Barakaldo": "Barakaldo CF",
    "Cultural Leonesa": "CyD Leonesa", "Zamora": "Zamora CF",
    "Cacereño": "CP Cacereño", "Unionistas de Salamanca": "Unionistas de Salamanca CF",
    "Deportivo Fabril": "RC Deportivo Fabril", "Arenas de Getxo": "Arenas Club",
    "Zaragoza": "Real Zaragoza", "Alcorcón": "AD Alcorcón",
    "Villarreal B": "Villarreal CF 'B'", "Murcia": "Real Murcia CF",
    "Hércules": "Hércules de Alicante CF", "Antequera": "Antequera CCF",
    "Jaén": "Real Jaén CF", "Sant Andreu": "UE Sant Andreu",
    "Huesca": "SD Huesca", "Europa": "CE Europa", "Algeciras": "Algeciras CF",
    "Teruel": "CD Teruel", "Rayo Majadahonda": "CF Rayo Majadahonda",
    "Juventud de Torremolinos": "Juventud de Torremolinos CF",
}

DIAGNOSTICS = {"fuente": "BDFutbol vía RapidAPI", "escudos_en_clasificaciones": None,
               "catalogo_rfef": None, "leaders": {}, "plantilla_sonda": None}


def _norm_name(value):
    text = unicodedata.normalize("NFD", str(value or ""))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _as_int(value):
    try:
        return int(float(value)) if value is not None and value != "" else None
    except (TypeError, ValueError):
        return None


def _describe(payload):
    """Resume la forma de una respuesta sin volcar datos personales."""
    data = payload.get("data") if isinstance(payload, dict) else payload
    info = {"tipo": type(data).__name__}
    if isinstance(data, dict):
        info["claves"] = sorted(data.keys())[:30]
        info["listas"] = {k: len(v) for k, v in data.items() if isinstance(v, list)}
        for key, value in data.items():
            rows = value if isinstance(value, list) else None
            if rows is None and isinstance(value, dict):
                for sub in ("items", "players", "leaders", "results", "squad"):
                    if isinstance(value.get(sub), list):
                        rows = value[sub]
                        break
            if rows and isinstance(rows[0], dict):
                info.setdefault("campos_primera_fila", {})[key] = sorted(rows[0].keys())[:30]
    elif isinstance(data, list):
        info["filas"] = len(data)
        if data and isinstance(data[0], dict):
            info["campos_primera_fila"] = sorted(data[0].keys())[:30]
    return info


def _leader_categories(payload):
    data = payload.get("data") if isinstance(payload, dict) else payload
    if isinstance(data, dict) and isinstance(data.get("leaders"), (dict, list)):
        data = data["leaders"]
    categories = {}
    if isinstance(data, list):
        rows = [r for r in data if isinstance(r, dict)]
        if rows:
            categories["leaders"] = rows
    elif isinstance(data, dict):
        for key, value in data.items():
            rows = None
            if isinstance(value, list):
                rows = value
            elif isinstance(value, dict):
                for sub in ("items", "players", "leaders", "results"):
                    if isinstance(value.get(sub), list):
                        rows = value[sub]
                        break
            rows = [r for r in (rows or []) if isinstance(r, dict)]
            if rows:
                categories[str(key)] = rows
    return categories


def _position_code(raw):
    text = _norm_name(raw)
    if "portero" in text or text in ("por", "gk", "goalkeeper"):
        return "POR"
    if "defensa" in text or text in ("dfc", "def", "defender"):
        return "DFC"
    if "centrocampista" in text or "medio" in text or text in ("mc", "mid", "midfielder"):
        return "MC"
    if "delantero" in text or text in ("dc", "del", "forward", "attacker"):
        return "DC"
    return None


def sync_rfef_catalog(published):
    """Enlaza los 130 clubes RFEF de las clasificaciones con career_clubs.

    Reutiliza el club existente cuando el nombre coincide de forma exacta
    (normalizado) o mediante la lista cerrada de alias; el resto se crea con
    provider='bdfutbol'. Guarda el nombre BDFutbol en short_name si estaba
    vacío, para que equipo.html pueda casar la fila de clasificación.
    Nunca sobrescribe un logo existente con un valor nulo: BDFutbol no
    facilita escudos en clasificaciones ni en partidos (0/130 y 0/688
    comprobado el 2026-12-19), así que el fallback es iniciales.
    Devuelve {(slug_grupo, provider_club_id): club_id} y el conteo.
    """
    existing = supabase_request(
        "career_clubs", "GET",
        {"select": "id,name,short_name,provider,provider_club_id,logo_url", "limit": "2000"},
    ) or []
    by_name = {}
    for club in existing:
        for key in (club.get("name"), club.get("short_name")):
            if key:
                by_name.setdefault(_norm_name(key), club)
    club_id_by_bdf = {}
    to_create, links, short_name_updates = [], [], []
    reused = 0
    for group_slug, season, items, label in published:
        base_slug = group_slug.rsplit("-g", 1)[0]
        group_name = label.split("·")[-1].strip()
        for item in items:
            bdf_id = item.get("provider_club_id")
            name = item.get("club_name")
            alias = RFEF_CLUB_ALIASES.get(name, name)
            club = by_name.get(_norm_name(alias)) or by_name.get(_norm_name(name))
            if club:
                reused += 1
                club_id_by_bdf[(group_slug, bdf_id)] = club["id"]
                if not club.get("short_name") and name and _norm_name(name) != _norm_name(club.get("name")):
                    short_name_updates.append((club["id"], name))
                links.append({"club_id": club["id"], "competition_slug": base_slug,
                                  "season": season, "group_name": group_name})
            elif bdf_id:
                to_create.append({
                    "provider": "bdfutbol", "provider_club_id": str(bdf_id),
                    "name": name, "short_name": item.get("club_short_name"),
                    "country_code": "ESP", "logo_url": item.get("logo_url"),
                    "logo_source": "BDFutbol" if item.get("logo_url") else None,
                    "logo_rights_status": "pending", "active": True,
                    "source_updated_at": datetime.now(ZoneInfo("UTC")).isoformat(),
                    "_group_slug": group_slug, "_season": season, "_group_name": group_name,
                })
    created = 0
    if to_create:
        rows = [{k: v for k, v in row.items() if not k.startswith("_")} for row in to_create]
        for start in range(0, len(rows), 100):
            supabase_request("career_clubs", "POST",
                             {"on_conflict": "provider,provider_club_id"},
                             rows[start:start + 100],
                             "resolution=merge-duplicates,return=minimal")
        ids = [row["provider_club_id"] for row in to_create]
        resolved = []
        for start in range(0, len(ids), 100):
            resolved.extend(supabase_request(
                "career_clubs", "GET",
                {"select": "id,provider_club_id", "provider": "eq.bdfutbol",
                 "provider_club_id": "in.(" + ",".join(ids[start:start + 100]) + ")"}) or [])
        id_map = {row["provider_club_id"]: row["id"] for row in resolved}
        for row in to_create:
            club_id = id_map.get(row["provider_club_id"])
            if club_id:
                created += 1
                club_id_by_bdf[(row["_group_slug"], row["provider_club_id"])] = club_id
                links.append({"club_id": club_id,
                              "competition_slug": row["_group_slug"].rsplit("-g", 1)[0],
                              "season": row["_season"], "group_name": row["_group_name"]})
    for club_id, short_name in short_name_updates:
        supabase_request("career_clubs", "PATCH", {"id": f"eq.{club_id}"},
                         {"short_name": short_name}, "return=minimal")
    # Un club solo puede tener un enlace por competición/temporada; si un
    # alias casara dos filas, nos quedamos con la primera y lo contamos.
    unique_links = {}
    for link in links:
        unique_links.setdefault(
            (link["club_id"], link["competition_slug"], link["season"]), link)
    link_rows = list(unique_links.values())
    for start in range(0, len(link_rows), 100):
        supabase_request("career_club_competitions", "POST",
                         {"on_conflict": "club_id,competition_slug,season"},
                         link_rows[start:start + 100],
                         "resolution=merge-duplicates,return=minimal")
    summary = {"clubes_en_clasificaciones": sum(len(i) for _, _, i, _ in published),
               "reutilizados": reused, "creados_o_actualizados": created,
               "enlaces_competicion": len(link_rows)}
    print(f"CATÁLOGO RFEF: {summary}")
    return club_id_by_bdf, summary


def sync_rfef_leaders(published, club_id_by_bdf):
    """Importa stats reales de /leaders (goleadores, minutos, tarjetas...).

    Solo 2 llamadas extra (Primera y Segunda RFEF) para respetar la cuota
    Basic de RapidAPI. Es cobertura parcial (rankings de máximos), no la
    plantilla completa: la interfaz debe decirlo. Si la forma de la
    respuesta no es reconocible, no se escribe nada y queda el diagnóstico.
    """
    season_label = published[0][1] if published else SEASON
    # club BDFutbol -> club_id, sin distinguir grupo dentro de la competición
    club_by_bdf_id = {}
    for (group_slug, bdf_id), club_id in club_id_by_bdf.items():
        club_by_bdf_id.setdefault(str(bdf_id), club_id)
    for code, base_slug in (("spain-rfef-1", "primera-rfef"), ("spain-rfef-2", "segunda-rfef")):
        diag = {"endpoint": f"/competitions/{code}/seasons/{SEASON}/leaders"}
        DIAGNOSTICS["leaders"][base_slug] = diag
        try:
            payload = get_json(f"/competitions/{code}/seasons/{SEASON}/leaders", {})
        except Exception as exc:
            diag["error"] = f"{type(exc).__name__}: {exc}"[:300]
            print(f"AVISO leaders {base_slug}: {diag['error']}")
            continue
        diag["forma"] = _describe(payload)
        categories = _leader_categories(payload)
        diag["categorias"] = {k: len(v) for k, v in categories.items()}
        players, stats = {}, {}
        for category, rows in categories.items():
            cat = _norm_name(category)
            for row in rows:
                player = row.get("player") if isinstance(row.get("player"), dict) else {}
                club = row.get("club") or row.get("team") or {}
                if not isinstance(club, dict):
                    club = {}
                pid = player.get("id") or row.get("player_id")
                name = player.get("name") or row.get("player_name") or row.get("name")
                if pid is None or not name:
                    continue
                pid = str(pid)
                club_bdf_id = club.get("id") or row.get("club_id") or row.get("team_id")
                club_id = club_by_bdf_id.get(str(club_bdf_id)) if club_bdf_id is not None else None
                players.setdefault(pid, {
                    "provider": "bdfutbol", "provider_player_id": pid, "name": name,
                    "position": _position_code(player.get("position") or row.get("position")),
                    "photo_url": logo_of(player), "photo_source": "BDFutbol" if logo_of(player) else None,
                    "photo_rights_status": "pending", "current_club_id": club_id,
                    "active": True,
                    "metadata": {"club_name_bdfutbol": club.get("name") or row.get("club_name"),
                                 "competition_slug": base_slug, "cobertura": "leaders_parcial"},
                    "source_updated_at": datetime.now(ZoneInfo("UTC")).isoformat(),
                })
                if club_id and not players[pid].get("current_club_id"):
                    players[pid]["current_club_id"] = club_id
                entry = stats.setdefault(pid, {"raw": {}})
                nested = row.get("stats") if isinstance(row.get("stats"), dict) else {}
                def pick(*keys):
                    for key in keys:
                        if row.get(key) is not None:
                            return _as_int(row.get(key))
                        if nested.get(key) is not None:
                            return _as_int(nested.get(key))
                    return None
                direct = {
                    "goals": pick("goals", "goles"),
                    "assists": pick("assists", "asistencias"),
                    "appearances": pick("matches", "appearances", "played", "partidos"),
                    "minutes": pick("minutes", "minutos"),
                }
                for field, value in direct.items():
                    if value is not None:
                        entry[field] = value
                yellow = pick("yellow_cards", "yellow", "amarillas")
                red = pick("red_cards", "red", "rojas")
                if yellow is not None:
                    entry["raw"]["yellow_cards"] = yellow
                if red is not None:
                    entry["raw"]["red_cards"] = red
                value = pick("value", "total", "count")
                if value is not None:
                    if any(t in cat for t in ("goal", "goleador", "goles")) and "goals" not in entry:
                        entry["goals"] = value
                    elif any(t in cat for t in ("minute", "minuto")) and "minutes" not in entry:
                        entry["minutes"] = value
                    elif any(t in cat for t in ("match", "partido", "appearance")) and "appearances" not in entry:
                        entry["appearances"] = value
                    elif any(t in cat for t in ("yellow", "amarilla")):
                        entry["raw"].setdefault("yellow_cards", value)
                    elif any(t in cat for t in ("red", "roja")):
                        entry["raw"].setdefault("red_cards", value)
                    elif any(t in cat for t in ("assist", "asistencia")) and "assists" not in entry:
                        entry["assists"] = value
        usable = {pid: e for pid, e in stats.items()
                  if any(e.get(f) is not None for f in ("goals", "assists", "appearances", "minutes"))
                  or e["raw"]}
        diag["jugadores_reconocidos"] = len(players)
        diag["jugadores_con_stats"] = len(usable)
        if not usable:
            diag["importado"] = False
            print(f"LEADERS {base_slug}: forma no reconocible o sin stats; no se escribe nada.")
            continue
        player_rows = [players[pid] for pid in usable if pid in players]
        for start in range(0, len(player_rows), 100):
            supabase_request("career_players", "POST",
                             {"on_conflict": "provider,provider_player_id"},
                             player_rows[start:start + 100],
                             "resolution=merge-duplicates,return=minimal")
        resolved = []
        ids = [row["provider_player_id"] for row in player_rows]
        for start in range(0, len(ids), 100):
            resolved.extend(supabase_request(
                "career_players", "GET",
                {"select": "id,provider_player_id", "provider": "eq.bdfutbol",
                 "provider_player_id": "in.(" + ",".join(ids[start:start + 100]) + ")"}) or [])
        id_map = {row["provider_player_id"]: row["id"] for row in resolved}
        stat_rows, comp_links = [], []
        for pid, entry in usable.items():
            if pid not in id_map:
                continue
            stat_rows.append({
                "player_id": id_map[pid], "competition_slug": base_slug,
                "season": season_label,
                "appearances": entry.get("appearances"), "minutes": entry.get("minutes"),
                "goals": entry.get("goals"), "assists": entry.get("assists"),
                "raw_totals": entry["raw"], "source": "BDFutbol API · leaders (cobertura parcial)",
                "source_updated_at": datetime.now(ZoneInfo("UTC")).isoformat(),
            })
            comp_links.append({"player_id": id_map[pid], "competition_slug": base_slug,
                               "season": season_label})
        for start in range(0, len(stat_rows), 100):
            supabase_request("career_player_season_stats", "POST",
                             {"on_conflict": "player_id,competition_slug,season"},
                             stat_rows[start:start + 100],
                             "resolution=merge-duplicates,return=minimal")
            supabase_request("career_player_competitions", "POST",
                             {"on_conflict": "player_id,competition_slug,season"},
                             comp_links[start:start + 100],
                             "resolution=merge-duplicates,return=minimal")
        diag["importado"] = True
        diag["stats_publicadas"] = len(stat_rows)
        print(f"LEADERS {base_slug}: {len(stat_rows)} jugadores con stats reales publicados.")


def probe_rfef_squad(published):
    """Sonda de 1 llamada: ¿/clubs/{id}/squad trae plantilla, stats y escudo?

    No importa la plantilla de un solo club (sería cobertura engañosa) ni
    las 130 (130 llamadas > cuota mensual Basic). Solo deja evidencia de
    la forma de la respuesta en el diagnóstico para decidir el siguiente
    paso con datos, no con suposiciones.
    """
    first = next((item for _, _, items, _ in published for item in items
                  if item.get("provider_club_id")), None)
    if not first:
        return
    club_id = first["provider_club_id"]
    diag = {"club_bdfutbol_id": str(club_id), "club": first.get("club_name")}
    DIAGNOSTICS["plantilla_sonda"] = diag
    for season_param in (published[0][1], SEASON):
        try:
            payload = get_json(f"/clubs/{club_id}/squad", {"season": season_param})
            diag["season_param_ok"] = season_param
            diag["forma"] = _describe(payload)
            text = json.dumps(payload)[:200000].lower()
            diag["menciona_logo_o_imagen"] = any(
                token in text for token in ("logo", "image_url", "crest", "badge"))
            diag["menciona_goles_o_minutos"] = any(
                token in text for token in ("goals", "goles", "minutes", "minutos"))
            print(f"SONDA PLANTILLA {first.get('club_name')}: {diag['forma']}")
            return
        except Exception as exc:
            diag.setdefault("errores", []).append(
                f"season={season_param}: {type(exc).__name__}: {exc}"[:300])
    print(f"AVISO sonda plantilla: {diag.get('errores')}")

def _leaders_ya_importados(previous_payload):
    """True si una ejecución anterior ya publicó stats de leaders RFEF."""
    diag = (previous_payload or {}).get("diagnostico_rfef") or {}
    leaders = diag.get("leaders") or {}
    return any(isinstance(v, dict) and v.get("importado")
               for v in leaders.values())


def main():
    if not KEY:
        raise RuntimeError("Falta el secreto BDFUTBOL_RAPIDAPI_KEY en GitHub.")
    calendar_year = int(os.getenv("CALENDAR_YEAR", SEASON))
    season_start = date(int(SEASON), 7, 1)
    season_end = date(int(SEASON) + 1, 6, 30)
    # BDFutbol admite consultar una competición y temporada completas;
    # así evitamos gastar una petición por cada ventana mensual.
    windows = [(None, None)]
    print(f"CALENDARIO BDFUTBOL · TEMPORADA {SEASON}-{str(int(SEASON)+1)[-2:]} · consulta completa")
    rows, errors, successful = [], [], []
    seen = set()

    # Payload anterior: se lee antes de consultar nada para decidir el modo
    # y para conservar calendario/fecha si esta pasada no obtiene datos.
    output_path = Path("datos_futbol_espanol.json")
    previous_payload = {}
    if output_path.exists():
        try:
            loaded = json.loads(output_path.read_text(encoding="utf-8"))
            previous_payload = loaded if isinstance(loaded, dict) else {}
        except (OSError, json.JSONDecodeError):
            print("AVISO: no se pudo leer el calendario anterior; se conserva el archivo sin sobrescribirlo.")
            raise
    previous = previous_payload.get("partidos", [])
    if not isinstance(previous, list):
        previous = []
    # Modo ligero mientras las stats RFEF sigan sin poblar: solo
    # clasificaciones + catálogo + leaders + sonda (~5 llamadas, segundos).
    # Así la ejecución ocupa poco tiempo el grupo de concurrencia compartido
    # con noticias/fútbol (publicar-datos-pelota-caliente) y gasta poca
    # cuota; el calendario se conserva del JSON anterior. En cuanto una
    # pasada importe leaders, la siguiente vuelve sola al modo completo.
    modo_ligero = not _leaders_ya_importados(previous_payload)
    DIAGNOSTICS["modo"] = "ligero_solo_rfef" if modo_ligero else "completo"

    # Freno de cuota: si la pasada anterior ya chocó con el límite de
    # RapidAPI hace menos de 12 h, no gastar otra llamada (ni publicar otro
    # JSON idéntico). Confirmado el 2026-12-19: el workflow corre, pero la
    # primera llamada devuelve 429 (cuota Basic mensual agotada). Un
    # lanzamiento manual (workflow_dispatch) sí reintenta, p. ej. tras
    # subir de plan o al reiniciarse el ciclo.
    if (previous_payload.get("estado") == "sin_datos"
            and any("límite de peticiones" in str(e)
                    for e in previous_payload.get("errores", []))
            and os.environ.get("GITHUB_EVENT_NAME") != "workflow_dispatch"):
        try:
            ultimo = datetime.fromisoformat(
                str(previous_payload.get("ultimo_intento", "")).replace("Z", "+00:00"))
            edad_h = (datetime.now(ZoneInfo("UTC")) - ultimo).total_seconds() / 3600
        except ValueError:
            edad_h = None
        if edad_h is not None and edad_h < 12:
            print(f"Cuota RapidAPI agotada hace {edad_h:.1f} h; se espera sin gastar llamadas. "
                  "Lanzamiento manual (workflow_dispatch) para reintentar ya.")
            return

    quota_limited = False
    standings_ok = False
    try:
        total_standings, published = sync_spanish_standings()
        standings_ok = True
        print(f"RFEF: {total_standings} equipos publicados en siete grupos.")
        logos = sum(1 for _, _, items, _ in published for i in items if i.get("logo_url"))
        DIAGNOSTICS["escudos_en_clasificaciones"] = f"{logos}/{total_standings}"
        print(f"ESCUDOS RFEF EN CLASIFICACIONES BDFUTBOL: {logos}/{total_standings}.")
        # Catálogo + leaders + sonda: como mucho 3 llamadas extra a BDFutbol.
        # Un fallo aquí no debe tumbar el calendario ni las clasificaciones.
        try:
            club_id_by_bdf, summary = sync_rfef_catalog(published)
            DIAGNOSTICS["catalogo_rfef"] = summary
            if calls <= MAX_CALLS - 5:
                sync_rfef_leaders(published, club_id_by_bdf)
                probe_rfef_squad(published)
            else:
                print("Sin presupuesto de llamadas para leaders/sonda en esta ejecución.")
        except Exception as exc:
            DIAGNOSTICS["catalogo_error"] = f"{type(exc).__name__}: {exc}"[:500]
            print(f"AVISO catálogo/leaders RFEF: {DIAGNOSTICS['catalogo_error']}")
    except Exception as exc:
        errors.append(f"Clasificaciones RFEF: {type(exc).__name__}: {exc}")
        print(f"AVISO: {errors[-1]}")
        if "429" in str(exc) or "límite de peticiones" in str(exc).casefold():
            quota_limited = True
    if modo_ligero and standings_ok:
        DIAGNOSTICS["calendario"] = "omitido_en_modo_ligero_hasta_importar_leaders"
        print("Modo ligero: se omite el calendario hasta importar las stats RFEF.")
    elif quota_limited:
        DIAGNOSTICS["calendario"] = "omitido_por_limite_de_cuota"
        print("Cuota agotada en clasificaciones: no se gastan más llamadas en partidos.")
    for code, label in ([] if (modo_ligero and standings_ok) or quota_limited else COMPETITIONS):
        competition_complete = False
        for start, end in windows:
            page = 1
            while True:
                try:
                    params = {
                        "competition": code,
                        "season": SEASON,
                        "page": page,
                        "limit": LIMIT,
                    }
                    if start and end:
                        params["date_from"] = start.isoformat()
                        params["date_to"] = end.isoformat()
                    payload = get_json("/matches", params)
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
    ahora = datetime.now(ZoneInfo("UTC")).isoformat()
    hubo_datos = bool(standings_ok or successful)
    estado = "ok" if hubo_datos and not errors else ("parcial" if hubo_datos else "sin_datos")
    DIAGNOSTICS["estado"] = estado
    DIAGNOSTICS["ultimo_intento"] = ahora
    DIAGNOSTICS["peticiones_realizadas"] = calls
    output = {
        # Solo avanza si esta pasada obtuvo datos; si no, se conserva la
        # fecha real de los datos y el intento queda en ultimo_intento.
        "ultima_actualizacion": ahora if hubo_datos else (
            previous_payload.get("ultima_actualizacion") or ahora),
        "ultimo_intento": ahora,
        "estado": estado,
        "proveedor": "BDFutbol vía RapidAPI",
        "temporada": SEASON,
        "anio_calendario_consultado": calendar_year,
        "rango_consultado": {"desde": season_start.isoformat(), "hasta": season_end.isoformat()},
        "competiciones_consultadas": successful,
        "peticiones_realizadas": calls,
        "diagnostico_rfef": DIAGNOSTICS,
        "errores": errors,
        "partidos": rows,
    }
    output_path.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"BDFutbol: {len(rows)} partidos; {calls} peticiones; {len(successful)} competiciones.")
    print(f"DIAGNÓSTICO RFEF: {DIAGNOSTICS}")
    if not hubo_datos:
        # NO salir con error tras escribir el JSON: el paso de guardado del
        # workflow no lleva `if: always()` y no podemos editar workflows
        # (la integración de GitHub devuelve 403 en .github/workflows/*).
        # Salir con error aquí era justo lo que impedía publicar el
        # diagnóstico cuando todo fallaba (p. ej. cuota RapidAPI agotada).
        # El fallo queda visible en estado/errores del JSON y como
        # anotación de error en el log de Actions.
        print("::error::BDFutbol sin datos en esta pasada; diagnóstico publicado en datos_futbol_espanol.json (estado=sin_datos).")
    elif not successful:
        # Las clasificaciones RFEF y el diagnóstico sí se publicaron; el
        # JSON conserva los partidos anteriores.
        print("AVISO: sin partidos nuevos; se publica el diagnóstico RFEF.")


if __name__ == "__main__":
    main()
