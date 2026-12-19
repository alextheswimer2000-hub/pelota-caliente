#!/usr/bin/env python3
"""Sincroniza partidos y resultados de la porra en Supabase.

La fuente es datos_marcadores.json, que ya genera sincronizar_futbol.py
desde Football-Data.org (sin gastar cuota extra de API). Este script
sube a public.porra_matches solo las competiciones de la porra y la
ventana útil (14 días atrás para cerrar resultados y 21 adelante para
pronosticar), con la clave service_role leída del entorno. Esa clave
nunca se escribe en el repositorio ni en los registros: solo viaja en
la cabecera de la petición a Supabase.

El cliente (porra.html) lee porra_matches y guarda pronósticos con la
RPC porra_submit; nadie puede crear partidos ni resultados desde el
navegador. El ranking se calcula en servidor desde esta tabla.

Uso:
  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 sincronizar_porra.py
  python3 sincronizar_porra.py --dry-run   # sin red ni clave: solo cuenta
"""
import argparse
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Mismo orden de prioridad que muestra porra.html. Solo competiciones
# con horario real de Football-Data.org: "Spanish First Division" es la
# misma LaLiga que "Primera Division" pero con fecha de jornada de
# BDFutbol (domingo 12:00), y "Spanish Second Division" solo viene de
# BDFutbol con esa misma hora falsa. Con ellas en la porra se podría
# pronosticar un partido ya jugado (duplicado o cierre tardío), así que
# quedan fuera hasta tener horarios reales de Segunda.
COMPETITIONS = [
    "Primera Division",
    "Premier League",
    "UEFA Champions League",
    "Champions League",
    "Serie A",
    "Bundesliga",
    "Ligue 1",
    "Eredivisie",
    "Primeira Liga",
]
WINDOW_PAST_DAYS = 14
WINDOW_FUTURE_DAYS = 21
BATCH_SIZE = 200
DEFAULT_SUPABASE_URL = "https://dhqyayfjthubyauxfndv.supabase.co"


def parse_kickoff(value):
    try:
        kickoff = datetime.fromisoformat(str(value or "").replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    if kickoff.tzinfo is None:
        kickoff = kickoff.replace(tzinfo=timezone.utc)
    return kickoff


def valid_goals(value):
    return isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 30


def to_row(match, now):
    """Convierte un partido de datos_marcadores.json en fila porra_matches.

    Devuelve None si el partido no es de la porra, cae fuera de la
    ventana o le faltan datos imprescindibles. Los goles solo se
    guardan con el partido finalizado: un marcador en directo o un
    dato a medias jamás cierra un pronóstico.
    """
    if not isinstance(match, dict):
        return None
    competition = str(match.get("competicion") or "").strip()
    if competition not in COMPETITIONS:
        return None
    match_id = str(match.get("id") or "").strip()
    home = str(match.get("local") or "").strip()
    away = str(match.get("visitante") or "").strip()
    kickoff = parse_kickoff(match.get("fecha"))
    if not match_id or len(match_id) > 64 or not home or not away or kickoff is None:
        return None
    if not (now - timedelta(days=WINDOW_PAST_DAYS)
            <= kickoff <= now + timedelta(days=WINDOW_FUTURE_DAYS)):
        return None
    status = str(match.get("estado") or "SCHEDULED").strip().upper() or "SCHEDULED"
    home_goals = match.get("goles_local")
    away_goals = match.get("goles_visitante")
    finished = status == "FINISHED" and valid_goals(home_goals) and valid_goals(away_goals)
    if status == "FINISHED" and not finished:
        # Finalizado sin marcador fiable: se guarda como tal pero sin
        # goles, y el ranking lo ignora hasta que la fuente lo complete.
        home_goals = away_goals = None
    elif not finished:
        home_goals = away_goals = None
    return {
        "match_id": match_id,
        "competition": competition[:80],
        "home_team": home[:80],
        "away_team": away[:80],
        "kickoff": kickoff.astimezone(timezone.utc).isoformat(),
        "home_goals": home_goals,
        "away_goals": away_goals,
        "status": status[:32],
        "updated_at": now.astimezone(timezone.utc).isoformat(),
    }


def build_rows(matches, now=None):
    now = now or datetime.now(timezone.utc)
    rows = {}
    for match in matches or []:
        row = to_row(match, now)
        if row:
            rows[row["match_id"]] = row
    return sorted(rows.values(), key=lambda r: (r["kickoff"], r["match_id"]))


def upsert_rows(rows, supabase_url, service_role_key):
    """Upsert por lotes vía PostgREST con service_role (salta RLS)."""
    import requests

    url = supabase_url.rstrip("/") + "/rest/v1/porra_matches?on_conflict=match_id"
    headers = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    sent = 0
    for start in range(0, len(rows), BATCH_SIZE):
        batch = rows[start:start + BATCH_SIZE]
        response = requests.post(url, headers=headers, json=batch, timeout=40)
        if response.status_code >= 300:
            raise RuntimeError(
                f"Supabase rechazó el lote {start // BATCH_SIZE + 1} "
                f"(HTTP {response.status_code}): {response.text[:300]}"
            )
        sent += len(batch)
    return sent


def main(argv=None):
    parser = argparse.ArgumentParser(description="Sincroniza porra_matches en Supabase")
    parser.add_argument("--input", default="datos_marcadores.json",
                        help="JSON de partidos (por defecto datos_marcadores.json)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Solo transforma y cuenta; no toca la red")
    args = parser.parse_args(argv)

    path = Path(args.input)
    if not path.exists():
        print(f"ERROR: no existe {path}; ejecuta antes sincronizar_futbol.py",
              file=sys.stderr)
        return 2
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = build_rows(payload.get("partidos") or [])
    finished = sum(1 for r in rows if r["status"] == "FINISHED" and r["home_goals"] is not None)
    print(f"Porra: {len(rows)} partidos en ventana ({finished} finalizados con resultado)")
    if args.dry_run:
        for row in rows[:3]:
            print("  ejemplo:", row["kickoff"], row["competition"],
                  row["home_team"], "-", row["away_team"], row["status"])
        return 0
    if not rows:
        print("ERROR: ningún partido válido; no se toca porra_matches", file=sys.stderr)
        return 2
    supabase_url = os.getenv("SUPABASE_URL", "").strip() or DEFAULT_SUPABASE_URL
    service_role_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_SECRET_KEY", "").strip()
    )
    if not service_role_key:
        print("ERROR: falta SUPABASE_SERVICE_ROLE_KEY en el entorno "
              "(secreto de GitHub Actions); sin ella no se puede escribir "
              "en porra_matches", file=sys.stderr)
        return 2
    sent = upsert_rows(rows, supabase_url, service_role_key)
    print(f"Porra sincronizada: {sent} partidos guardados en porra_matches")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
