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

def rows(obj, keys=("leagues","matches","fixtures","items","results","data")):
    if isinstance(obj,list): return [x for x in obj if isinstance(x,dict)]
    if isinstance(obj,dict):
        for k in keys:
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
    targets = [
        ("LaLiga", "ESP", ("laliga",)),
        ("LaLiga2", "ESP", ("laliga2",)),
        ("Premier League", "ENG", ("premier league",)),
        ("Championship", "ENG", ("championship",)),
        ("Champions League", "INT-2", ("champions league",)),
    ]
    for label, code, name_terms in targets:
        league=next((x for x in catalogue
            if str(val(x.get("country_code"))).upper()==code
            and any(term in str(val(x.get("name"))).casefold() for term in name_terms)),None)
        if not league:
            print(f"FIXTURE_SAMPLE | {label} | NO_EN_CATALOGO")
            continue
        lid=league.get("id")
        try:
            detail=get(f"/leagues/{lid}")
            if isinstance(detail,dict) and isinstance(detail.get("league"),dict): detail=detail["league"]
            season=str(val(detail.get("season") or detail.get("current_season") or league.get("current_season") or league.get("season") or ""))
            payload=get(f"/leagues/{lid}/matches?season={season}&status=all")
            matches=rows(payload)
            print(f"FIXTURE_SAMPLE | {label} | total={len(matches)} | season={season} | payload_type={type(payload).__name__} | payload_keys={list(payload.keys()) if isinstance(payload,dict) else 'list'} | sample={str(payload)[:1200]}")
            if not matches:
                for query in ("", "?status=all", "?status=played", "?status=upcoming"):
                    alt=get(f"/leagues/{lid}/matches{query}")
                    alt_rows=rows(alt)
                    print(f"FIXTURE_ALT | {label} | query={query or 'default'} | rows={len(alt_rows)} | payload={str(alt)[:500]}")
            sample=next((m for m in matches if str(m.get("status","")).casefold() in ("finished","ft","played","after_extra_time","after_penalties")),None)
            if sample:
                mid=sample.get("id")
                print(f"MATCH_SHAPE | {label} | keys={sorted(sample.keys())} | id={mid} | status={sample.get('status')}")
                lineups=get(f"/matches/{mid}/lineups")
                for side in ("home","away"):
                    side_data=lineups.get(side,{}) if isinstance(lineups,dict) else {}
                    team=side_data.get("team",{}) if isinstance(side_data,dict) else {}
                    starters=rows(side_data.get("starters"),("players","items")) if isinstance(side_data,dict) else []
                    bench=rows(side_data.get("subs") or side_data.get("bench"),("players","items")) if isinstance(side_data,dict) else []
                    print(f"LINEUP_SHAPE | {label} | side={side} | team={team} | confirmed={side_data.get('confirmed') if isinstance(side_data,dict) else None} | starters={len(starters)} | bench={len(bench)} | starter_sample={starters[:2]}")
        except Exception as e:
            print(f"FIXTURE_ERROR | {label} | {type(e).__name__}: {e}")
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
