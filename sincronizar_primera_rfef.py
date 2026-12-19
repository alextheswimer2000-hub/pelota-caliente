#!/usr/bin/env python3
"""Importa plantillas y máximos de Primera RFEF desde API-Football.

Estado 2026-12-19: sin filas en Supabase (0 clubes/jugadores de
primera-rfef). La documentación del proyecto indica que el secreto
API_FOOTBALL_API_KEY no estaba configurado y el plan gratuito de
API-Football no cubre la temporada en curso (solo temporadas
pasadas), así que este importador no es hoy una fuente real de
escudos/stats 2026-27. La fuente activa es BDFutbol
(sincronizar_bdfutbol.py). Si se configura una clave con acceso a la
temporada, este script importa escudos (team.logo), plantillas y
stats de máximos goleadores/asistentes a career_player_season_stats.
"""
from __future__ import annotations
import os
import time
from datetime import datetime, timezone
from typing import Any
import requests

KEY=os.environ["API_FOOTBALL_API_KEY"].strip()
SUPABASE_URL=os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_KEY=os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()
SEASON=int(os.getenv("API_FOOTBALL_SEASON","2026"))
DELAY=float(os.getenv("API_FOOTBALL_DELAY_SECONDS","6.2"))
BASE="https://v3.football.api-sports.io"
HTTP=requests.Session()
HTTP.headers.update({"x-apisports-key":KEY,"User-Agent":"PelotaCalienteCareer/1.0"})
LAST_CALL=0.0

def api_get(path:str,params:dict[str,Any]|None=None)->Any:
    global LAST_CALL
    wait=DELAY-(time.monotonic()-LAST_CALL)
    if wait>0: time.sleep(wait)
    r=HTTP.get(BASE+path,params=params,timeout=35)
    LAST_CALL=time.monotonic()
    if r.status_code==429:
        retry=int(r.headers.get("Retry-After","60"))
        time.sleep(max(retry,60))
        r=HTTP.get(BASE+path,params=params,timeout=35)
        LAST_CALL=time.monotonic()
    r.raise_for_status()
    payload=r.json()
    if payload.get("errors"):
        raise RuntimeError(f"API-Football {path}: {payload['errors']}")
    return payload.get("response",[])

def sb(table:str,method:str="GET",params:dict[str,str]|None=None,body:Any=None,prefer:str|None=None)->Any:
    headers={"apikey":SUPABASE_KEY,"Content-Type":"application/json"}
    if not SUPABASE_KEY.startswith("sb_secret_"):
        headers["Authorization"]="Bearer "+SUPABASE_KEY
    if prefer: headers["Prefer"]=prefer
    r=HTTP.request(method,f"{SUPABASE_URL}/rest/v1/{table}",headers=headers,params=params,json=body,timeout=60)
    if not r.ok: raise RuntimeError(f"Supabase {table} {r.status_code}: {r.text[:700]}")
    return r.json() if r.text.strip() else None

def batches(values:list[dict[str,Any]],size:int=100):
    for i in range(0,len(values),size): yield values[i:i+size]

def pos(raw:Any)->str|None:
    v=str(raw or "").casefold()
    if "goalkeeper" in v or "keeper" in v: return "POR"
    if "defender" in v: return "DFC"
    if "midfielder" in v: return "MC"
    if "attacker" in v or "forward" in v: return "DC"
    return None

def main()->None:
    leagues=api_get("/leagues",{"country":"Spain","season":SEASON})
    rfef=[x for x in leagues if "primera" in str(x.get("league",{}).get("name","")).casefold()
          and "rfef" in str(x.get("league",{}).get("name","")).casefold()]
    if not rfef:
        raise RuntimeError(f"API-Football no devuelve Primera RFEF para {SEASON}. No se importará una competición vacía.")
    groups=[]
    for item in rfef:
        league=item.get("league",{})
        coverage=item.get("seasons",[])
        season=next((x for x in coverage if x.get("year")==SEASON),{})
        groups.append({"id":str(league.get("id")),"name":str(league.get("name")),"coverage":season.get("coverage",{})})
    print("Grupos Primera RFEF:",[(g["id"],g["name"]) for g in groups])
    if len(groups)>5:
        raise RuntimeError(f"Se han encontrado {len(groups)} grupos inesperados; revisar antes de consumir cuota.")
    team_records=[]
    for group in groups:
        teams=api_get("/teams",{"league":group["id"],"season":SEASON})
        for item in teams:
            team=item.get("team",{})
            if team.get("id") is not None:
                team_records.append({"team":team,"venue":item.get("venue") or {},"group":group["name"],"league_id":group["id"]})
    if not team_records:
        raise RuntimeError("No se encontraron clubes de Primera RFEF.")
    # Presupuesto del plan gratuito: 100 llamadas/día. Contamos la consulta
    # de ligas, una consulta de equipos por grupo y una plantilla por club.
    # Así permitimos importar los cinco grupos completos (sin cortar equipos).
    estimated_requests = 1 + len(groups) + len(team_records) + 2 * len(groups)
    daily_limit = int(os.getenv("API_FOOTBALL_DAILY_LIMIT", "100"))
    if estimated_requests > daily_limit:
        raise RuntimeError(
            f"Primera RFEF completa necesita {estimated_requests} llamadas "
            f"(límite configurado: {daily_limit}). No se importará una cobertura parcial."
        )
    print(
        f"Clubes detectados: {len(team_records)}; grupos: {len(groups)}; "
        f"llamadas estimadas: {estimated_requests}/{daily_limit}. "
        "Se consultará una plantilla por club."
    )
    competition={"slug":"primera-rfef","name":"Primera RFEF","country_code":"ESP","tier":3,
        "competition_type":"league","active":True,"provider":"api-football",
        "provider_competition_id":",".join(g["id"] for g in groups)}
    sb("career_competitions","POST",{"on_conflict":"slug"},competition,"resolution=merge-duplicates,return=minimal")

    clubs=[]
    for item in team_records:
        t=item["team"];v=item["venue"]
        clubs.append({"provider":"api-football","provider_club_id":str(t["id"]),"name":t.get("name") or "Club",
            "short_name":t.get("code"),"country_code":"ESP","logo_url":t.get("logo"),
            "logo_source":"API-Football","logo_rights_status":"pending","stadium":v.get("name"),
            "founded":t.get("founded"),"active":True,"source_updated_at":datetime.now(timezone.utc).isoformat()})
    for batch in batches(clubs):
        sb("career_clubs","POST",{"on_conflict":"provider,provider_club_id"},batch,"resolution=merge-duplicates,return=minimal")
    team_ids=[str(x["team"]["id"]) for x in team_records]
    club_rows=[]
    for start in range(0,len(team_ids),100):
        club_rows.extend(sb("career_clubs","GET",{"select":"id,provider_club_id","provider":"eq.api-football",
            "provider_club_id":"in.("+",".join(team_ids[start:start+100])+")"}) or [])
    club_map={x["provider_club_id"]:x["id"] for x in club_rows}
    if len(club_map)!=len(team_records): raise RuntimeError("No se han podido resolver todos los clubes importados.")

    links=[];players_by_id={}
    for i,item in enumerate(team_records,1):
        team=item["team"];team_id=str(team["id"]);club_id=club_map[team_id]
        links.append({"club_id":club_id,"competition_slug":"primera-rfef","season":f"{SEASON}-{str(SEASON + 1)[-2:]}",
            "group_name":item["group"]})
        payload=api_get("/players/squads",{"team":team_id})
        squad=next((x.get("players",[]) for x in payload if str(x.get("team",{}).get("id"))==team_id),[])
        for p in squad:
            pid=p.get("id")
            if pid is None or not p.get("name"): continue
            players_by_id[str(pid)]={"provider":"api-football","provider_player_id":str(pid),"name":p["name"],
                "nationality":None,"position":pos(p.get("position")),"photo_url":p.get("photo"),
                "photo_source":"API-Football","photo_rights_status":"pending","current_club_id":club_id,
                "active":True,"metadata":{"age":p.get("age"),"shirt_number":p.get("number"),
                    "position_raw":p.get("position"),"competition_group":item["group"]},
                "source_updated_at":datetime.now(timezone.utc).isoformat()}
        print(f"  Plantillas consultadas: {i}/{len(team_records)}")
    if not players_by_id: raise RuntimeError("Las respuestas de plantillas no contienen jugadores.")
    for batch in batches(links):
        sb("career_club_competitions","POST",{"on_conflict":"club_id,competition_slug,season"},batch,
            "resolution=merge-duplicates,return=minimal")
    player_rows=list(players_by_id.values())
    for batch in batches(player_rows):
        sb("career_players","POST",{"on_conflict":"provider,provider_player_id"},batch,
            "resolution=merge-duplicates,return=minimal")
    player_keys=list(players_by_id.keys());resolved=[]
    for start in range(0,len(player_keys),100):
        resolved.extend(sb("career_players","GET",{"select":"id,provider_player_id","provider":"eq.api-football",
            "provider_player_id":"in.("+",".join(player_keys[start:start+100])+")"}) or [])
    id_map={x["provider_player_id"]:x["id"] for x in resolved}
    player_links=[{"player_id":id_map[pid],"competition_slug":"primera-rfef","season":f"{SEASON}-{str(SEASON + 1)[-2:]}"}
        for pid in player_keys if pid in id_map]
    for batch in batches(player_links):
        sb("career_player_competitions","POST",{"on_conflict":"player_id,competition_slug,season"},batch,
            "resolution=merge-duplicates,return=minimal")
    # Stats reales de máximos (2 llamadas por grupo): goles, asistencias,
    # partidos, minutos y tarjetas a career_player_season_stats. Cobertura
    # parcial (rankings), no plantilla completa con stats de todos.
    season_label = f"{SEASON}-{str(SEASON + 1)[-2:]}"
    stats_by_player = {}
    for group in groups:
        for endpoint in ("/players/topscorers", "/players/topassists"):
            try:
                rows = api_get(endpoint, {"league": group["id"], "season": SEASON})
            except Exception as exc:
                print(f"AVISO {endpoint} grupo {group['id']}: {exc}")
                continue
            for row in rows if isinstance(rows, list) else []:
                player = row.get("player") or {}
                pid = player.get("id")
                if pid is None:
                    continue
                for stat in row.get("statistics") or []:
                    if str((stat.get("league") or {}).get("id")) not in (group["id"], "None"):
                        continue
                    games = stat.get("games") or {}
                    goals = stat.get("goals") or {}
                    cards = stat.get("cards") or {}
                    shots = stat.get("shots") or {}
                    entry = stats_by_player.setdefault(str(pid), {"raw": {}})
                    for field, value in (("appearances", games.get("appearences") or games.get("appearances")),
                                         ("minutes", games.get("minutes")),
                                         ("goals", goals.get("total")),
                                         ("assists", goals.get("assists"))):
                        if value is not None:
                            entry[field] = value
                    if cards.get("yellow") is not None:
                        entry["raw"]["yellow_cards"] = cards["yellow"]
                    if cards.get("red") is not None:
                        entry["raw"]["red_cards"] = cards["red"]
                    if shots.get("total") is not None:
                        entry["raw"]["total_shots"] = shots["total"]
                    if shots.get("on") is not None:
                        entry["raw"]["shots_on_target"] = shots["on"]
                    rating = games.get("rating")
                    if rating is not None:
                        try:
                            entry["average_rating"] = float(rating)
                        except (TypeError, ValueError):
                            pass
    stat_rows = []
    for pid, entry in stats_by_player.items():
        if pid not in id_map:
            continue
        stat_rows.append({"player_id": id_map[pid], "competition_slug": "primera-rfef",
                          "season": season_label, "appearances": entry.get("appearances"),
                          "minutes": entry.get("minutes"), "goals": entry.get("goals"),
                          "assists": entry.get("assists"),
                          "average_rating": entry.get("average_rating"),
                          "raw_totals": entry["raw"],
                          "source": "API-Football · topscorers/topassists (cobertura parcial)",
                          "source_updated_at": datetime.now(timezone.utc).isoformat()})
    for batch in batches(stat_rows):
        sb("career_player_season_stats", "POST",
           {"on_conflict": "player_id,competition_slug,season"}, batch,
           "resolution=merge-duplicates,return=minimal")
    print(f"Stats de máximos Primera RFEF publicadas: {len(stat_rows)} jugadores.")
    print(f"IMPORTACIÓN RFEF COMPLETADA: {len(team_records)} clubes; {len(player_rows)} jugadores; {len(groups)} grupos.")
    print("Edades guardadas cuando las proporciona la API. Medias y derechos de imágenes siguen pendientes de verificación.")

if __name__=="__main__": main()
