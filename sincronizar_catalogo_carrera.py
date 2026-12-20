#!/usr/bin/env python3
"""Importa clubes y futbolistas reales del catálogo PitchAPI al Modo Carrera.

No crea medias ni edades ficticias. Las fotografías quedan registradas con
estado de derechos pendiente hasta validar su reutilización en la interfaz.
"""
from __future__ import annotations

import os
import re
import time
from datetime import datetime, timezone
from typing import Any

import requests

PITCH_BASE = "https://api.pitchapi.dev/v1"
PITCH_KEY = os.environ["PITCHAPI_API_KEY"].strip()
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()
MAX_MATCHES = int(os.getenv("CAREER_MATCHES_PER_LEAGUE", "50"))
TIMEOUT = 35

# Las ligas nuevas van primero: si PitchAPI agota la cuota a mitad de
# ejecución, las que aún no tenían estadísticas no quedan otra vez al final.
TARGETS = [
    {"slug":"bundesliga","name":"Bundesliga","country":"GER","names":("bundesliga","1. bundesliga","1 bundesliga"),"tier":1,"type":"league"},
    {"slug":"seriea","name":"Serie A","country":"ITA","names":("serie a","serie a enilive"),"tier":1,"type":"league"},
    {"slug":"ligue1","name":"Ligue 1","country":"FRA","names":("ligue 1","ligue 1 mcdonald's","ligue 1 mcdonalds"),"tier":1,"type":"league"},
    {"slug":"eredivisie","name":"Eredivisie","country":"NED","names":("eredivisie",),"tier":1,"type":"league"},
    {"slug":"primeiraliga","name":"Primeira Liga","country":"POR","names":("primeira liga","liga portugal"),"tier":1,"type":"league"},
    {"slug":"laliga","name":"LaLiga","country":"ESP","names":("laliga","la liga"),"tier":1,"type":"league"},
    {"slug":"laliga2","name":"LaLiga 2","country":"ESP","names":("laliga2","laliga 2"),"tier":2,"type":"league"},
    {"slug":"premier","name":"Premier League","country":"ENG","names":("premier league",),"tier":1,"type":"league"},
    {"slug":"championship","name":"Championship","country":"ENG","names":("championship",),"tier":2,"type":"league"},
    {"slug":"champions","name":"Champions League","country":"INT-2","names":("champions league",),"tier":1,"type":"continental"},
]
UNAVAILABLE = {
    "slug":"primera-rfef","name":"Primera RFEF","country":"ESP","tier":3,
    "type":"league","active":False,"provider":None,"provider_competition_id":None
}

SESSION = requests.Session()
SESSION.headers.update({"User-Agent":"PelotaCalienteCareer/1.0","X-API-KEY":PITCH_KEY})

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def unwrap(payload: Any) -> Any:
    if isinstance(payload,dict):
        if payload.get("error"):
            raise RuntimeError(str(payload["error"]))
        return payload.get("data",payload)
    return payload

def get_pitch(path: str, params: dict[str,Any] | None = None) -> Any:
    response=SESSION.get(PITCH_BASE+path,params=params,timeout=TIMEOUT)
    if response.status_code==429:
        delay=min(int(response.headers.get("Retry-After","5")),60)
        print(f"PitchAPI límite temporal; esperando {delay}s.")
        time.sleep(delay)
        response=SESSION.get(PITCH_BASE+path,params=params,timeout=TIMEOUT)
    response.raise_for_status()
    return unwrap(response.json())

def list_rows(value: Any, keys: tuple[str,...]) -> list[dict[str,Any]]:
    if isinstance(value,list):
        return [x for x in value if isinstance(x,dict)]
    if isinstance(value,dict):
        for key in keys:
            if isinstance(value.get(key),list):
                return [x for x in value[key] if isinstance(x,dict)]
    return []

def text(value: Any) -> str:
    if isinstance(value,dict):
        for key in ("name","label","display_name","value"):
            if value.get(key) is not None:
                return str(value[key])
    return str(value or "")

def pick(obj: dict[str,Any], *keys: str) -> Any:
    for key in keys:
        value=obj.get(key)
        if value not in (None,""):
            return value
    return None

def sb_request(table: str, method: str="GET", params: dict[str,str] | None=None,
               body: Any=None, prefer: str | None=None) -> Any:
    headers={"apikey":SUPABASE_KEY,"Content-Type":"application/json"}
    if not SUPABASE_KEY.startswith("sb_secret_"):
        headers["Authorization"]="Bearer "+SUPABASE_KEY
    if prefer:
        headers["Prefer"]=prefer
    response=SESSION.request(method,f"{SUPABASE_URL}/rest/v1/{table}",
        headers=headers,params=params,json=body,timeout=60)
    if not response.ok:
        raise RuntimeError(f"Supabase {response.status_code} en {table}: {response.text[:800]}")
    return response.json() if response.text.strip() else None

def chunks(items: list[dict[str,Any]], size: int=100):
    for start in range(0,len(items),size):
        yield items[start:start+size]

def season_of(value: Any) -> str:
    if isinstance(value,dict):
        value=pick(value,"name","label","season","start")
    return str(value or "")

def choose_league(catalogue: list[dict[str,Any]], target: dict[str,Any]) -> dict[str,Any] | None:
    # Preferir coincidencia exacta para no confundir Bundesliga con
    # 2. Bundesliga ni Primeira Liga con Liga Portugal 2.
    best=None; best_score=-1
    for league in catalogue:
        name=text(league.get("name")).casefold().strip()
        code=text(league.get("country_code")).upper().strip()
        if code!=target["country"]:
            continue
        for term in target["names"]:
            if name==term:
                score=3
            elif name.startswith(term):
                score=2
            elif term in name:
                score=1
            else:
                continue
            if score>best_score:
                best=league; best_score=score
    return best

def team_from_match(match: dict[str,Any], side: str) -> dict[str,Any]:
    keys=(f"{side}_team",f"{side}Team",side)
    for key in keys:
        value=match.get(key)
        if isinstance(value,dict) and pick(value,"id","team_id"):
            return value
    return {}

def position(value: Any) -> str | None:
    if isinstance(value,dict):
        value=pick(value,"name","label","value","display_name","id")
    raw=text(value).strip().casefold().replace("_"," ").replace("/","-")
    if not raw:
        return None
    if raw.isdigit():
        n=int(raw)
        if n in (11,): return "POR"
        if n in (1,32,33,34,35,37,38,68,73): return "DFC"
        if n in (2,64,66,75,83,84,85): return "MC"
        if n in (3,4,71,72,87,95,103,104,105,106,115): return "DC"
        return None
    if any(x in raw for x in ("goalkeeper","goal keeper","keeper","portero","portera","gk")): return "POR"
    if raw in ("g","goalie"): return "POR"
    if any(x in raw for x in ("defender","defence","defense","centre-back","center-back","full-back","fullback","wing-back")): return "DFC"
    if raw in ("cb","lb","rb","lwb","rwb","df","def","d","li","ld"): return "DFC"
    if any(x in raw for x in ("midfielder","midfield","central midfield","defensive midfield","attacking midfield")): return "MC"
    if raw in ("cm","dm","am","lm","rm","m","mid"): return "MC"
    if any(x in raw for x in ("attacker","forward","striker","winger","centre-forward","center-forward")): return "DC"
    if raw in ("cf","st","fw","f","delantero","delantera","dc","ei","ed"): return "DC"
    return None

def parse_date(value: Any) -> str | None:
    if not value:
        return None
    raw=str(value).strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}",raw):
        return raw
    try:
        return datetime.fromisoformat(raw.replace("Z","+00:00")).date().isoformat()
    except ValueError:
        return None

def lineup_players(side_data: dict[str,Any]) -> list[dict[str,Any]]:
    found=[]
    for group in ("starters","subs","bench"):
        for item in list_rows(side_data.get(group),("players","items")):
            player=item.get("player") if isinstance(item.get("player"),dict) else item
            pid=pick(player,"id","player_id") or item.get("player_id")
            name=text(pick(player,"name","short_name") or item.get("name"))
            if not pid or not name:
                continue
            raw_pos=pick(player,"position","position_name")
            if raw_pos is None:
                raw_pos=pick(item,"position","position_name")
            pos=position(raw_pos)
            if group=="starters" and not pos:
                # En titulares, position_id es una casilla de la formación, no una demarcación.
                try:
                    px=float(item.get("pitch_x"))
                    if px<=0.18: pos="POR"
                    elif px<=0.43: pos="DFC"
                    elif px<=0.68: pos="MC"
                    else: pos="DC"
                except (TypeError,ValueError):
                    pos=None
            elif group in ("subs","bench") and not pos:
                # Para suplentes, PitchAPI define position_id: 0 portero, 1 defensa,
                # 2 centrocampista, 3 atacante. Las coordenadas de suplentes son cero.
                pos={0:"POR",1:"DFC",2:"MC",3:"DC"}.get(item.get("position_id"))
            photo=pick(player,"image_url","photo_url","image")
            if isinstance(photo,dict):
                photo=pick(photo,"url","src")
            found.append({
                "provider_player_id":str(pid),"name":name,
                "position":pos,"shirt_number":pick(player,"shirt_number","number") or item.get("shirt_number"),
                "photo_url":photo
            })
    return found


def player_stats_rows(payload: Any) -> list[dict[str,Any]]:
    return list_rows(payload,("players","items","results","player_stats"))

def numeric_stat(stat: dict[str,Any]) -> float | None:
    value=stat.get("value")
    if isinstance(value,dict):
        value=value.get("value",value.get("count",value.get("total")))
    if isinstance(value,bool) or value is None:
        return None
    try:
        return float(value)
    except (TypeError,ValueError):
        return None

def extract_player_stat_values(row: dict[str,Any]) -> dict[str,float]:
    # PitchAPI publica grupos top_stats, attack, defense, duels y,
    # ocasionalmente, physical_metrics. Algunas respuestas los incluyen
    # directamente en la fila, no dentro de row["stats"].
    groups=row.get("stats") or row.get("statistics") or row.get("groups")
    if groups is None:
        groups=[row.get(key) for key in
            ("top_stats","attack","defense","duels","physical_metrics")
            if row.get(key) is not None]
    if isinstance(groups,dict):
        groups=[groups]
    values={}
    if not isinstance(groups,list):
        return values
    for group in groups:
        if not isinstance(group,dict):
            continue
        items=group.get("stats") or group.get("statistics") or group.get("items") or group.get("values")
        if items is None and pick(group,"key","name") is not None:
            items=[group]
        if isinstance(items,dict):
            items=list(items.values())
        if not isinstance(items,list):
            continue
        for stat in items:
            if not isinstance(stat,dict):
                continue
            # Algunas versiones envuelven cada métrica en {"stat": {...}}.
            stat_data=stat.get("stat") if isinstance(stat.get("stat"),dict) else stat
            raw_key=pick(stat,"key","name","id") or pick(stat_data,"key","name","id")
            key=str(raw_key or "").casefold().replace("-","_").replace(" ","_")
            value=numeric_stat(stat_data)
            if value is None:
                value=numeric_stat(stat)
            if value is None or not key:
                continue
            values[key]=values.get(key,0.0)+value
    return values

def player_id_from_stat_row(row: dict[str,Any]) -> str | None:
    player=row.get("player") if isinstance(row.get("player"),dict) else {}
    value=pick(row,"player_id") or pick(player,"id","player_id")
    if value is None and str(row.get("id","")).startswith("p_"):
        value=row.get("id")
    return str(value) if value is not None else None

def stat_value(values: dict[str,float], *keys: str) -> float | None:
    for key in keys:
        if key in values:
            return values[key]
    return None


def main() -> None:
    catalogue=list_rows(get_pitch("/leagues"),("leagues","items","results"))
    if not catalogue:
        raise RuntimeError("PitchAPI devolvió un catálogo vacío.")
    competitions=[]
    for target in TARGETS:
        league=choose_league(catalogue,target)
        if not league:
            print(f"NO DISPONIBLE EN PITCHAPI: {target['name']}")
            continue
        lid=league.get("id")
        detail=get_pitch(f"/leagues/{lid}")
        if isinstance(detail,dict) and isinstance(detail.get("league"),dict):
            detail=detail["league"]
        season=season_of(pick(detail,"season","current_season") or pick(league,"season","current_season"))
        if not season:
            seasons=league.get("seasons") or []
            season=season_of(seasons[0]) if seasons else ""
        if not season:
            print(f"TEMPORADA DESCONOCIDA: {target['name']}")
            continue
        competitions.append({**target,"provider":"pitchapi","provider_competition_id":str(lid),"season":season,"active":True})
    competitions.append({**UNAVAILABLE,"season":"2026/27"})
    comp_rows=[{
        "slug":c["slug"],"name":c["name"],"country_code":c.get("country"),
        "tier":c.get("tier"),"competition_type":c.get("type","league"),
        "active":c.get("active",True),"provider":c.get("provider"),
        "provider_competition_id":c.get("provider_competition_id")
    } for c in competitions]
    sb_request("career_competitions","POST",{"on_conflict":"slug"},comp_rows,
        "resolution=merge-duplicates,return=minimal")
    print("COMPETICIONES REGISTRADAS:",", ".join(c["name"] for c in competitions))

    all_clubs: dict[str,dict[str,Any]]={}
    all_players: dict[str,dict[str,Any]]={}
    player_competitions: set[tuple[str,str,str]] = set()
    club_competitions: set[tuple[str,str,str]] = set()
    season_stats: dict[tuple[str,str,str],dict[str,Any]] = {}
    match_stats: list[dict[str,Any]] = []
    for comp in competitions:
        if comp.get("provider")!="pitchapi":
            continue
        slug=comp["slug"]
        matches_payload=get_pitch(f"/leagues/{comp['provider_competition_id']}/matches",
            {"season":comp["season"],"status":"all"})
        matches=list_rows(matches_payload,("matches","fixtures","items","results"))
        played=[m for m in matches if str(m.get("status","")).casefold() in
            ("finished","ft","played","after_extra_time","after_penalties")]
        played.sort(key=lambda m:str(m.get("time_utc") or m.get("date") or ""),reverse=True)
        selected=played[:MAX_MATCHES]
        print(f"{comp['name']} {comp['season']}: {len(matches)} partidos publicados; analizando {len(selected)} finalizados.")
        # Procesar cronológicamente para que el club más reciente sea el último asignado.
        selected.sort(key=lambda m:str(m.get("time_utc") or m.get("date") or ""))
        for index,match in enumerate(selected,1):
            match_id=match.get("id")
            if not match_id:
                continue
            try:
                lineups=get_pitch(f"/matches/{match_id}/lineups")
            except Exception as exc:
                print(f"Aviso: alineación no disponible {match_id}: {exc}")
                continue
            for side in ("home","away"):
                side_data=lineups.get(side,{}) if isinstance(lineups,dict) else {}
                if not isinstance(side_data,dict):
                    continue
                team=(side_data.get("team") if isinstance(side_data.get("team"),dict) else None) or team_from_match(match,side)
                team_id=pick(team,"id","team_id")
                team_name=text(pick(team,"name","short_name"))
                if not team_id or not team_name:
                    continue
                club_key=str(team_id)
                club=all_clubs.setdefault(club_key,{
                    "provider":"pitchapi","provider_club_id":club_key,"name":team_name,
                    "short_name":pick(team,"short_name"),"country_code":comp["country"],
                    "logo_url":pick(team,"image_url","logo_url"),"logo_source":"PitchAPI","logo_rights_status":"pending","active":True,
                    "source_updated_at":now_iso()
                })
                club["name"]=team_name
                club["country_code"]=pick(team,"country_code") or (None if comp["country"].startswith("INT") else comp["country"])
                if pick(team,"image_url","logo_url"):
                    club["logo_url"]=pick(team,"image_url","logo_url")
                for person in lineup_players(side_data):
                    pid=person["provider_player_id"]
                    player=all_players.setdefault(pid,{
                        "provider":"pitchapi","provider_player_id":pid,"name":person["name"],
                        "position":person["position"],"lineup_position":person["position"],"photo_url":person["photo_url"],
                        "photo_source":"PitchAPI","photo_rights_status":"pending",
                        "nationality":None,"birth_date":None,"current_club_provider_id":club_key,
                        "active":True,"metadata":{},"appearances_by_comp":{},"_last_seen_at":"","source_updated_at":now_iso()
                    })
                    player["name"]=person["name"]
                    if person["position"]:
                        player["position"]=person["position"]
                        player["lineup_position"]=person["position"]
                    if person["photo_url"]:
                        player["photo_url"]=person["photo_url"]
                    match_time=str(match.get("time_utc") or match.get("date") or "")
                    if match_time >= player.get("_last_seen_at",""):
                        player["current_club_provider_id"]=club_key
                        player["_last_seen_at"]=match_time
                    player["appearances_by_comp"][slug]=player["appearances_by_comp"].get(slug,0)+1
                    player["metadata"].update({"shirt_number":person["shirt_number"],"competition_slug":slug})
                    player_competitions.add((pid,slug,comp["season"]))
                club_competitions.add((club_key,slug,comp["season"]))
            # Estadísticas individuales reales del encuentro: minutos, goles, asistencias,
            # xG, xA y métricas adicionales publicadas por PitchAPI.
            try:
                stats_payload=get_pitch(f"/matches/{match_id}/players")
                for stat_row in player_stats_rows(stats_payload):
                    pid=player_id_from_stat_row(stat_row)
                    if not pid or pid not in all_players:
                        continue
                    values=extract_player_stat_values(stat_row)
                    match_date=parse_date(pick(match,"time_utc","date","kickoff_at","datetime"))
                    raw_round=pick(match,"round_name","round","matchday","match_day","week","round_number")
                    round_text=text(raw_round).strip() if raw_round is not None else ""
                    if round_text and round_text.isdigit():
                        round_text=f"Jornada {round_text}"
                    if not round_text and match_date:
                        round_text=f"Partido {match_date}"
                    match_stats.append({
                        "provider_player_id":pid,
                        "competition_slug":slug,
                        "season":comp["season"],
                        "provider_match_id":str(match_id),
                        "match_date":match_date,
                        "round_label":round_text or None,
                        "minutes":(int(stat_value(values,"minutes","minutes_played","mins")) if stat_value(values,"minutes","minutes_played","mins") is not None else None),
                        "goals":(int(stat_value(values,"goals","goal","goals_scored")) if stat_value(values,"goals","goal","goals_scored") is not None else None),
                        "assists":(int(stat_value(values,"assists","assist")) if stat_value(values,"assists","assist") is not None else None),
                        "expected_goals":stat_value(values,"xg","expected_goals"),
                        "expected_assists":stat_value(values,"xa","expected_assists"),
                        "rating":stat_value(values,"rating","rating_title","match_rating","performance_rating"),
                        "raw_stats":values,
                        "source":"PitchAPI",
                        "source_updated_at":now_iso()
                    })
                    key=(pid,slug,comp["season"])
                    aggregate=season_stats.setdefault(key,{
                        "appearances":0,"minutes":0,"goals":0,"assists":0,
                        "xg_sum":0.0,"xg_count":0,"xa_sum":0.0,"xa_count":0,
                        "rating_sum":0.0,"rating_count":0,"raw_totals":{}
                    })
                    aggregate["appearances"]+=1
                    mins=stat_value(values,"minutes","minutes_played","mins")
                    aggregate["minutes"]+=int(mins or 0)
                    aggregate["goals"]+=int(stat_value(values,"goals","goal","goals_scored") or 0)
                    aggregate["assists"]+=int(stat_value(values,"assists","assist") or 0)
                    xg=stat_value(values,"xg","expected_goals")
                    xa=stat_value(values,"xa","expected_assists")
                    rating=stat_value(values,"rating","match_rating","performance_rating")
                    if xg is not None: aggregate["xg_sum"]+=xg;aggregate["xg_count"]+=1
                    if xa is not None: aggregate["xa_sum"]+=xa;aggregate["xa_count"]+=1
                    if rating is not None: aggregate["rating_sum"]+=rating;aggregate["rating_count"]+=1
                    for stat_key,stat_total in values.items():
                        aggregate["raw_totals"][stat_key]=aggregate["raw_totals"].get(stat_key,0)+stat_total
            except Exception as exc:
                print(f"Aviso: estadísticas de jugadores no disponibles {match_id}: {exc}")
            if index % 20 == 0:
                print(f"  {comp['name']}: {index}/{len(selected)} partidos revisados; {len(all_players)} jugadores únicos.")
        time.sleep(0.08)

    if not all_clubs or not all_players:
        raise RuntimeError("No se han recuperado clubes y jugadores; no se publicará un catálogo vacío.")
    # Resolver y guardar los clubes primero.
    club_rows=list(all_clubs.values())
    for batch in chunks(club_rows):
        sb_request("career_clubs","POST",{"on_conflict":"provider,provider_club_id"},batch,
            "resolution=merge-duplicates,return=minimal")
    club_ids=sb_request("career_clubs","GET",{
        "select":"id,provider_club_id","provider":"eq.pitchapi",
        "provider_club_id":"in.("+",".join(all_clubs.keys())+")"
    }) or []
    club_map={r["provider_club_id"]:r["id"] for r in club_ids}
    if len(club_map)<len(all_clubs):
        raise RuntimeError(f"Solo se resolvieron {len(club_map)}/{len(all_clubs)} clubes internos.")
    club_links=[]
    for key,slug,season in club_competitions:
        if key in club_map:
            club_links.append({"club_id":club_map[key],"competition_slug":slug,"season":season})
    for batch in chunks(club_links):
        sb_request("career_club_competitions","POST",{"on_conflict":"club_id,competition_slug,season"},batch,
            "resolution=merge-duplicates,return=minimal")

    # Recuperar los datos ya conocidos y enriquecer con perfil a los jugadores
    # más presentes en cada competición. Así no se repiten cientos de consultas diarias.
    player_keys=list(all_players.keys())
    existing_rows=[]
    for start in range(0,len(player_keys),100):
        batch_ids=player_keys[start:start+100]
        existing_rows.extend(sb_request("career_players","GET",{
            "select":"provider_player_id,position,photo_url,nationality,birth_date,metadata",
            "provider":"eq.pitchapi",
            "provider_player_id":"in.("+",".join(batch_ids)+")"
        }) or [])
    existing_map={x["provider_player_id"]:x for x in existing_rows}
    for pid,player in all_players.items():
        old=existing_map.get(pid,{})
        old_meta=old.get("metadata") or {}
        player["metadata"]={**old_meta,**player["metadata"]}
        if old_meta.get("profile_checked"):
            player["position"]=old.get("position")
        else:
            player["position"]=player.get("lineup_position")
        player["photo_url"]=player.get("photo_url") or old.get("photo_url")
        player["nationality"]=old.get("nationality")
        player["birth_date"]=old.get("birth_date")
    profile_ids={
        pid for pid,player in all_players.items()
        if not (existing_map.get(pid,{}).get("metadata") or {}).get("profile_checked")
        or (
            not player.get("photo_url")
            and not (existing_map.get(pid,{}).get("metadata") or {}).get("photo_profile_checked")
        )
    }
    print(f"Jugadores únicos detectados: {len(all_players)}; fichas que se enriquecerán ahora: {len(profile_ids)}.")
    for index,pid in enumerate(profile_ids,1):
        player=all_players[pid]
        try:
            profile=get_pitch(f"/players/{pid}")
            if isinstance(profile,dict) and isinstance(profile.get("player"),dict):
                profile=profile["player"]
            if isinstance(profile,dict):
                player["name"]=text(pick(profile,"name","short_name") or player["name"])
                profile_position=position(pick(profile,"position","position_name","position_code","position_id"))
                player["position"]=profile_position or player.get("lineup_position")
                photo=pick(profile,"image_url","photo_url","image") or player["photo_url"]
                if isinstance(photo,dict): photo=pick(photo,"url","src")
                player["photo_url"]=photo
                player["nationality"]=text(pick(profile,"country","nationality","country_code")) or player["nationality"]
                player["birth_date"]=parse_date(pick(profile,"birth_date","date_of_birth","dob")) or player["birth_date"]
                player["metadata"].update({
                    "shirt_number":pick(profile,"shirt_number","number") or player["metadata"].get("shirt_number"),
                    "provider_position_id":pick(profile,"position_id"),
                    "profile_position_raw":pick(profile,"position","position_name","position_code","position_id"),
                    "age":pick(profile,"age") or player["metadata"].get("age"),
                    "height_cm":pick(profile,"height_cm","height") or player["metadata"].get("height_cm"),
                    "preferred_foot":pick(profile,"preferred_foot","foot") or player["metadata"].get("preferred_foot"),
                    "profile_checked":True,\n                    "photo_profile_checked":True,\n                    "photo_profile_checked_at":now_iso(),
                })
        except Exception as exc:
            player["position"]=player.get("lineup_position")
            print(f"Aviso: ficha individual no disponible {pid}: {exc}")
        if index % 50 == 0:
            print(f"  Fichas enriquecidas: {index}/{len(profile_ids)}")
    player_rows=[]
    for player in all_players.values():
        club_id=club_map.get(player.pop("current_club_provider_id",None))
        row={k:v for k,v in player.items() if k not in ("metadata","appearances_by_comp","_last_seen_at","lineup_position")}
        row["metadata"]={**player["metadata"],"sample_appearances":sum(player["appearances_by_comp"].values())}
        if club_id:
            row["current_club_id"]=club_id
        else:
            row.pop("current_club_id",None)
        player_rows.append(row)
    for batch in chunks(player_rows):
        sb_request("career_players","POST",{"on_conflict":"provider,provider_player_id"},batch,
            "resolution=merge-duplicates,return=minimal")
    player_ids=[]
    for start in range(0,len(player_keys),100):
        batch_ids=player_keys[start:start+100]
        player_ids.extend(sb_request("career_players","GET",{
            "select":"id,provider_player_id","provider":"eq.pitchapi",
            "provider_player_id":"in.("+",".join(batch_ids)+")"
        }) or [])
    player_map={r["provider_player_id"]:r["id"] for r in player_ids}
    links=[]
    for pid,slug,season in player_competitions:
        if pid in player_map:
            links.append({"player_id":player_map[pid],"competition_slug":slug,"season":season})
    # La relación conserva la participación del jugador por competición y temporada.
    if links:
        for batch in chunks(links):
            sb_request("career_player_competitions","POST",
                {"on_conflict":"player_id,competition_slug,season"},batch,
                "resolution=merge-duplicates,return=minimal")
    stat_rows=[]
    for (pid,slug,season),agg in season_stats.items():
        if pid not in player_map:
            continue
        stat_rows.append({
            "player_id":player_map[pid],"competition_slug":slug,"season":season,
            "appearances":agg["appearances"],"minutes":agg["minutes"],
            "goals":agg["goals"],"assists":agg["assists"],
            "expected_goals":round(agg["xg_sum"],3) if agg["xg_count"] else None,
            "expected_assists":round(agg["xa_sum"],3) if agg["xa_count"] else None,
            "average_rating":round(agg["rating_sum"]/agg["rating_count"],2) if agg["rating_count"] else None,
            "raw_totals":agg["raw_totals"],"source":"PitchAPI","source_updated_at":now_iso()
        })
    for batch in chunks(stat_rows):
        sb_request("career_player_season_stats","POST",
            {"on_conflict":"player_id,competition_slug,season"},batch,
            "resolution=merge-duplicates,return=minimal")
    match_stat_rows=[]
    for row in match_stats:
        internal_id=player_map.get(row.pop("provider_player_id"))
        if internal_id:
            row["player_id"]=internal_id
            match_stat_rows.append(row)
    for batch in chunks(match_stat_rows,100):
        sb_request("career_player_match_stats","POST",
            {"on_conflict":"player_id,competition_slug,season,provider_match_id"},batch,
            "resolution=merge-duplicates,return=minimal")
    print(f"IMPORTACIÓN COMPLETADA: {len(comp_rows)} competiciones; {len(club_map)} clubes; {len(player_map)} jugadores; {len(links)} relaciones; {len(stat_rows)} estadísticas de temporada; {len(match_stat_rows)} registros por partido.")
    print("Las imágenes se almacenan con photo_rights_status=pending; no se deben mostrar como autorizadas hasta validar los derechos.")
    print("Primera RFEF queda registrada como pendiente: PitchAPI no la incluye en el catálogo actual.")

if __name__=="__main__":
    main()
