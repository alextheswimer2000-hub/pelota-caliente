#!/usr/bin/env python3
"""Inspecciona la cobertura de PitchAPI para el Modo Carrera sin escribir en la BD."""
from __future__ import annotations
import os
import requests

API_FOOTBALL_KEY=os.environ.get('API_FOOTBALL_API_KEY','').strip()

BASE="https://api.pitchapi.dev/v1"
KEY=os.environ["PITCHAPI_API_KEY"].strip()
S=requests.Session()
S.headers.update({"X-API-KEY":KEY,"User-Agent":"PelotaCalienteCareer/1.0"})

def get(path):
    r=S.get(BASE+path,timeout=30)
    r.raise_for_status()
    payload=r.json()
    if isinstance(payload,dict) and payload.get("error"):
        raise RuntimeError(str(payload["error"]))
    return payload.get("data",payload) if isinstance(payload,dict) else payload

def rows(obj):
    if isinstance(obj,list): return [x for x in obj if isinstance(x,dict)]
    if isinstance(obj,dict):
        for k in ("leagues","items","results","data"):
            if isinstance(obj.get(k),list): return [x for x in obj[k] if isinstance(x,dict)]
    return []

def val(x):
    if isinstance(x,dict): return x.get("name") or x.get("label") or x.get("season") or x.get("value") or ""
    return x or ""

def main():
    catalogue=rows(get("/leagues"))
    if not catalogue: raise RuntimeError("Catálogo PitchAPI vacío o formato desconocido")
    print(f"CATALOGO_TOTAL={len(catalogue)}")
    terms=("la liga","laliga","primera division","segunda division","primera federacion","primera rfef","segunda federacion","segunda rfef","primera rfef","premier league","championship","uefa champions league","champions league")
    candidates=[]
    for league in catalogue:
        name=str(val(league.get("name"))).strip()
        country=str(val(league.get("country"))).strip()
        code=str(val(league.get("country_code"))).strip()
        text=(name+" "+country+" "+code).casefold()
        if any(t in text for t in terms) or code.upper() in ("ESP","ENG","UEFA"):
            candidates.append(league)
    for league in candidates:
        lid=league.get("id")
        name=val(league.get("name"))
        country=val(league.get("country"))
        code=val(league.get("country_code"))
        season=val(league.get("current_season") or league.get("season"))
        detail={}
        if lid:
            try:
                raw=get(f"/leagues/{lid}")
                detail=raw.get("league",raw) if isinstance(raw,dict) else {}
            except Exception as e:
                print(f"DETAIL_ERROR {name}: {type(e).__name__}: {e}")
        season=val(detail.get("current_season") or detail.get("season") or season)
        print(f"LEAGUE | id={lid} | name={name} | country={country} | code={code} | season={season}")
    if API_FOOTBALL_KEY:
        print("API_FOOTBALL_KEY=CONFIGURADA")
        api_session=requests.Session()
        api_session.headers.update({"x-apisports-key":API_FOOTBALL_KEY})
        for league_id in (140,141,299,39,40,2):
            try:
                response=api_session.get("https://v3.football.api-sports.io/leagues",params={"id":league_id,"season":2026},timeout=25)
                response.raise_for_status()
                payload=response.json()
                for item in payload.get("response",[]):
                    league=item.get("league",{})
                    country=item.get("country",{})
                    season=next((x for x in item.get("seasons",[]) if x.get("year")==2026),{})
                    coverage=season.get("coverage",{})
                    print(f"API_FOOTBALL | id={league.get('id')} | name={league.get('name')} | country={country.get('name')} | season=2026 | players={coverage.get('players')} | fixtures={coverage.get('fixtures')}")
                if payload.get("errors"):
                    print(f"API_FOOTBALL_ERROR id={league_id}: {payload['errors']}")
            except Exception as e:
                print(f"API_FOOTBALL_ERROR id={league_id}: {type(e).__name__}: {e}")
    else:
        print("API_FOOTBALL_KEY=NO_CONFIGURADA")
    print("DIAGNOSTICO_COMPLETADO")

if __name__=="__main__": main()
