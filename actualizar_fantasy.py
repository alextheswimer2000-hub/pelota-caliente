import os
import random
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

import requests

API_BASE = "https://v3.football.api-sports.io"
LEAGUES = {
    "laliga": {"id": 140, "name": "LaLiga"},
    "premier": {"id": 39, "name": "Premier League"},
    "champions": {"id": 2, "name": "Champions League"},
}
SEASON = int(os.getenv("FOOTBALL_SEASON", "2026"))
MAX_PAGES_PER_COMPETITION = 3
PLAYERS_PER_MARKET = 10
TIMEOUT = 25


def required_env(name):
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Falta la variable de entorno {name}")
    return value.rstrip("/") if name == "SUPABASE_URL" else value


def api_get(path, params, api_key):
    response = requests.get(
        f"{API_BASE}/{path}",
        headers={"x-apisports-key": api_key},
        params=params,
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("errors"):
        raise RuntimeError(f"API-Football devolvió errores: {payload['errors']}")
    return payload


def supabase_request(url, service_key, method="GET", payload=None, params=None):
    headers = {
        "apikey": service_key,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=representation",
    }
    # Las claves secret modernas (sb_secret_...) autentican por apikey y no son JWT.
    # La cabecera Bearer se conserva únicamente para la antigua service_role JWT.
    if not service_key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {service_key}"
    response = requests.request(
        method,
        url,
        headers=headers,
        json=payload,
        params=params,
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    if not response.content:
        return []
    return response.json()


def normalize_position(value):
    value = (value or "").lower()
    if "goalkeeper" in value:
        return "POR"
    if "defender" in value:
        return "DEF"
    if "midfielder" in value:
        return "MED"
    if "attacker" in value or "forward" in value:
        return "DEL"
    return None


def aggregate_season_stats(stats_list):
    """Unifica estadísticas de un jugador si ha pasado por más de un club."""
    groups = {
        "games": ["appearences", "lineups", "minutes"],
        "goals": ["total", "assists"],
        "cards": ["yellow", "red"],
    }
    result = {}
    for group, fields in groups.items():
        result[group] = {}
        for field in fields:
            result[group][field] = sum(
                int(((entry.get(group) or {}).get(field)) or 0)
                for entry in stats_list
            )

    weighted_rating = []
    for entry in stats_list:
        games = entry.get("games") or {}
        try:
            rating = float(games.get("rating"))
        except (TypeError, ValueError):
            continue
        weight = int(games.get("minutes") or games.get("appearences") or 1)
        if weight > 0:
            weighted_rating.append((rating, weight))
    total_weight = sum(weight for _, weight in weighted_rating)
    result["rating"] = (
        round(sum(rating * weight for rating, weight in weighted_rating) / total_weight, 3)
        if total_weight else None
    )
    result["raw_stats"] = stats_list
    return result


def estimated_game_price(player, statistics):
    """Precio de juego inicial, no valor de mercado oficial."""
    stats = statistics or {}
    games = stats.get("games") or {}
    goals = stats.get("goals") or {}
    position = normalize_position(games.get("position")) or "MED"
    base = {"POR": 4.0, "DEF": 4.5, "MED": 5.0, "DEL": 5.5}[position]
    try:
        rating = float(games.get("rating") or 6.0)
    except (TypeError, ValueError):
        rating = 6.0
    appearances = int(games.get("appearences") or 0)
    scored = int(goals.get("total") or 0)
    assists = int(goals.get("assists") or 0)
    price = base + max(0, rating - 6.0) * 1.6
    price += min(appearances, 30) * 0.06 + scored * 0.28 + assists * 0.18
    return round(max(2.0, min(price, 20.0)), 2)


def collect_competition_players(competition_id, api_key):
    collected = []
    for page in range(1, MAX_PAGES_PER_COMPETITION + 1):
        payload = api_get(
            "players",
            {"league": competition_id, "season": SEASON, "page": page},
            api_key,
        )
        rows = payload.get("response") or []
        if not rows:
            break
        collected.extend(rows)
        paging = payload.get("paging") or {}
        total_pages = int(paging.get("total") or page)
        if page >= total_pages:
            break
    return collected


def sync_competition(slug, config, api_key, supabase_url, service_key, market_day):
    rows = collect_competition_players(config["id"], api_key)
    normalized = []
    stats_by_provider_id = {}
    for row in rows:
        player = row.get("player") or {}
        stats_list = row.get("statistics") or []
        stats = stats_list[0] if stats_list else {}
        provider_id = player.get("id")
        name = player.get("name")
        position = normalize_position((stats.get("games") or {}).get("position"))
        if not provider_id or not name or not position:
            continue
        team = stats.get("team") or {}
        provider_id = str(provider_id)
        stats_by_provider_id[provider_id] = stats_list
        normalized.append({
            "provider": "api-football",
            "provider_player_id": provider_id,
            "name": name,
            "position": position,
            "club_name": team.get("name"),
            "photo_url": player.get("photo"),
            "age": player.get("age"),
            "nationality": player.get("nationality"),
            "height": player.get("height"),
            "weight": player.get("weight"),
            "injured": player.get("injured"),
            "active": True,
            "updated_at": datetime.now(ZoneInfo("Europe/Madrid")).isoformat(),
        })

    if not normalized:
        print(f"[{slug}] API no devolvió jugadores utilizables; no se modifica el mercado.")
        return 0

    players_url = f"{supabase_url}/rest/v1/players"
    saved = supabase_request(
        players_url,
        service_key,
        method="POST",
        payload=normalized,
        params={"on_conflict": "provider,provider_player_id"},
    )
    player_map = {str(p["provider_player_id"]): p["id"] for p in saved}
    links = [
        {"competition_slug": slug, "player_id": player_map[str(row["provider_player_id"])], "active": True}
        for row in normalized
        if str(row["provider_player_id"]) in player_map
    ]
    if links:
        supabase_request(
            f"{supabase_url}/rest/v1/competition_players",
            service_key,
            method="POST",
            payload=links,
            params={"on_conflict": "competition_slug,player_id"},
        )

    # Guardar estadísticas de temporada, además de la ficha básica del futbolista.
    season_stats = []
    for provider_id, stats_list in stats_by_provider_id.items():
        player_id = player_map.get(provider_id)
        if not player_id or not stats_list:
            continue
        aggregated = aggregate_season_stats(stats_list)
        games = aggregated["games"]
        goals = aggregated["goals"]
        cards = aggregated["cards"]
        season_stats.append({
            "competition_slug": slug,
            "player_id": player_id,
            "season": SEASON,
            "appearances": games["appearences"],
            "lineups": games["lineups"],
            "minutes": games["minutes"],
            "rating": aggregated["rating"],
            "goals": goals["total"],
            "assists": goals["assists"],
            "yellow_cards": cards["yellow"],
            "red_cards": cards["red"],
            "raw_stats": aggregated["raw_stats"],
            "updated_at": datetime.now(ZoneInfo("Europe/Madrid")).isoformat(),
        })
    if season_stats:
        supabase_request(
            f"{supabase_url}/rest/v1/player_season_stats",
            service_key,
            method="POST",
            payload=season_stats,
            params={"on_conflict": "competition_slug,player_id,season"},
        )
    print(f"[{slug}] Estadísticas de temporada actualizadas para {len(season_stats)} jugadores.")

    # No se repone un mercado ya creado ese día: evita duplicados en reintentos.
    existing = supabase_request(
        f"{supabase_url}/rest/v1/market_listings",
        service_key,
        params={
            "select": "id",
            "competition_slug": f"eq.{slug}",
            "market_day": f"eq.{market_day}",
        },
    )
    if existing:
        print(f"[{slug}] Mercado de {market_day} ya creado ({len(existing)} ofertas); se conserva.")
        return len(existing)

    candidates = []
    for row in normalized:
        pid = player_map.get(str(row["provider_player_id"]))
        if not pid:
            continue
        stats_list = stats_by_provider_id.get(str(row["provider_player_id"]), [])
        candidates.append({
            "competition_slug": slug,
            "player_id": pid,
            "listed_price": estimated_game_price({}, stats_list[0] if stats_list else {}),
            "market_day": market_day,
            "status": "available",
        })

    random.SystemRandom().shuffle(candidates)
    listings = candidates[:PLAYERS_PER_MARKET]
    if len(listings) < PLAYERS_PER_MARKET:
        print(f"[{slug}] Aviso: solo hay {len(listings)} jugadores para el mercado diario.")
    if listings:
        supabase_request(
            f"{supabase_url}/rest/v1/market_listings",
            service_key,
            method="POST",
            payload=listings,
            params={"on_conflict": "competition_slug,market_day,player_id"},
        )
    print(f"[{slug}] {len(normalized)} jugadores sincronizados; {len(listings)} ofertas creadas.")
    return len(listings)


def main():
    api_key = required_env("API_FOOTBALL_KEY")
    supabase_url = required_env("SUPABASE_URL")
    service_key = required_env("SUPABASE_SERVICE_ROLE_KEY")
    market_day = datetime.now(ZoneInfo("Europe/Madrid")).date().isoformat()

    total = 0
    for slug, config in LEAGUES.items():
        total += sync_competition(
            slug, config, api_key, supabase_url, service_key, market_day
        )
    print(f"Proceso finalizado. Ofertas creadas o ya existentes: {total}.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
