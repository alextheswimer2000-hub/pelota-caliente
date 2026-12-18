#!/usr/bin/env python3
"""Calcula clasificaciones reales a partir de resultados publicados por PitchAPI.

PitchAPI no ofrece un endpoint de tablas: las posiciones se calculan aquí
desde los partidos finalizados. No se fabrican resultados ni puntos.
"""
from __future__ import annotations
import os, re, time
from datetime import datetime, timezone
from typing import Any
import requests

BASE="https://api.pitchapi.dev/v1"
KEY=os.environ["PITCHAPI_API_KEY"].strip()
SB=os.environ["SUPABASE_URL"].rstrip("/")
SB_KEY=os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()
SESSION=requests.Session()
SESSION.headers.update({"X-API-KEY":KEY,"User-Agent":"PelotaCalienteStandings/1.0"})
TIMEOUT=35

TARGETS=[
 {"slug":"laliga","name":"LaLiga","country":"ESP","countries":["ESP"],"tier":1,"terms":["laliga","la liga"]},
 {"slug":"laliga2","name":"LaLiga Hypermotion","country":"ESP","countries":["ESP"],"tier":2,"terms":["laliga2","laliga 2","segunda division","segunda división"]},
 {"slug":"premier","name":"Premier League","country":"ENG","countries":["ENG"],"tier":1,"terms":["premier league"]},
 {"slug":"championship","name":"Championship","country":"ENG","countries":["ENG"],"tier":2,"terms":["championship"]},
 {"slug":"seriea","name":"Serie A","country":"ITA","countries":["ITA"],"tier":1,"terms":["serie a"]},
 {"slug":"bundesliga","name":"Bundesliga","country":"GER","countries":["GER","DEU"],"tier":1,"terms":["bundesliga"]},
 {"slug":"ligue1","name":"Ligue 1","country":"FRA","countries":["FRA"],"tier":1,"terms":["ligue 1"]},
 {"slug":"primeiraliga","name":"Primeira Liga","country":"POR","countries":["POR","PRT"],"tier":1,"terms":["primeira liga","liga portugal"]},
 {"slug":"eredivisie","name":"Eredivisie","country":"NED","countries":["NED","NLD"],"tier":1,"terms":["eredivisie"]},
]
def unwrap(x:Any)->Any:
 if isinstance(x,dict):
  if x.get("error"): raise RuntimeError(str(x["error"]))
  return x.get("data",x)
 return x

def pitch(path:str,params:dict[str,str]|None=None)->Any:
 r=SESSION.get(BASE+path,params=params,timeout=TIMEOUT)
 if r.status_code==429:
  time.sleep(min(int(r.headers.get("Retry-After","5")),60))
  r=SESSION.get(BASE+path,params=params,timeout=TIMEOUT)
 r.raise_for_status()
 return unwrap(r.json())

def rows(x:Any,keys:tuple[str,...])->list[dict[str,Any]]:
 if isinstance(x,list): return [v for v in x if isinstance(v,dict)]
 if isinstance(x,dict):
  for k in keys:
   if isinstance(x.get(k),list): return [v for v in x[k] if isinstance(v,dict)]
 return []

def pick(x:dict[str,Any],*keys:str)->Any:
 for k in keys:
  v=x.get(k)
  if v not in (None,""): return v
 return None

def name_of(x:Any)->str:
 if isinstance(x,dict): return str(pick(x,"name","short_name","display_name","label") or "")
 return str(x or "")

def team_of(match:dict[str,Any],side:str)->dict[str,Any]:
 for k in (f"{side}_team",f"{side}Team",side,f"{side}_club"):
  v=match.get(k)
  if isinstance(v,dict): return v
 return {}

def score_of(match:dict[str,Any],side:str)->int|None:
 v=pick(match,f"score_{side}",f"{side}_score",f"goals_{side}")
 if isinstance(v,dict): v=pick(v,"total","goals","score","current")
 try: return int(v) if v is not None else None
 except (TypeError,ValueError): return None

def finished(match:dict[str,Any])->bool:
 status=str(pick(match,"status","match_status") or "").casefold().replace(" ","_")
 return status in {"finished","ft","played","after_extra_time","after_penalties","full_time","ended"}

def season_of(x:Any)->str:
 if isinstance(x,dict): x=pick(x,"name","label","season","start")
 return str(x or "")

def resolve(catalogue:list[dict[str,Any]],target:dict[str,Any])->dict[str,Any]|None:
 for item in catalogue:
  nm=name_of(item.get("name")).casefold().strip()
  country=str(pick(item,"country_code","country") or "").upper()
  if country in target.get("countries",[target["country"]]) and any(term in nm for term in target["terms"]):
   return item
 return None

def sb(table:str,method:str="GET",params:dict[str,str]|None=None,body:Any=None,prefer:str|None=None)->Any:
 headers={"apikey":SB_KEY,"Content-Type":"application/json"}
 if not SB_KEY.startswith("sb_secret_"): headers["Authorization"]="Bearer "+SB_KEY
 if prefer: headers["Prefer"]=prefer
 r=SESSION.request(method,f"{SB}/rest/v1/{table}",headers=headers,params=params,json=body,timeout=60)
 if not r.ok: raise RuntimeError(f"Supabase {r.status_code} {table}: {r.text[:700]}")
 return r.json() if r.text.strip() else None

def probe_logo_delivery(clubs:dict[str,dict[str,Any]])->None:
 # Comprueba cinco escudos reales sin consumir cuota de PitchAPI.
 samples={"Barcelona","Real Madrid","Atlético Madrid","Manchester City","Liverpool"}
 for club in clubs.values():
  if club.get("name") not in samples:
   continue
  url=club.get("logo_url")
  if not url:
   print("PRUEBA ESCUDO:",club.get("name"),"sin URL")
   continue
  try:
   response=requests.get(url,headers={"User-Agent":"PelotaCalienteLogoCheck/1.0"},stream=True,timeout=15)
   content_type=response.headers.get("Content-Type","")
   print("PRUEBA ESCUDO:",club.get("name"),"HTTP",response.status_code,"tipo",content_type,"URL",url)
   response.close()
  except requests.RequestException as exc:
   print("PRUEBA ESCUDO:",club.get("name"),"ERROR",str(exc)[:180])


def main()->None:
 catalogue=rows(pitch("/leagues"),("leagues","items","results"))
 if not catalogue: raise RuntimeError("PitchAPI devolvió un catálogo vacío.")
 all_rows=[]
 club_catalog={}
 competition_catalog=[]
 for target in TARGETS:
  league=resolve(catalogue,target)
  if not league:
   print("COMPETICIÓN SIN COBERTURA:",target["name"])
   continue
  lid=pick(league,"id","league_id")
  detail=pitch(f"/leagues/{lid}")
  if isinstance(detail,dict) and isinstance(detail.get("league"),dict): detail=detail["league"]
  season=season_of(pick(detail,"season","current_season") or pick(league,"season","current_season"))
  if not season:
   seasons=league.get("seasons") or []
   season=season_of(seasons[0]) if seasons else ""
  if not season:
   print("TEMPORADA NO DISPONIBLE:",target["name"]); continue
  competition_catalog.append({"slug":target["slug"],"name":target["name"],"country_code":target["country"],"tier":target.get("tier",1),"competition_type":"league","active":True,"provider":"pitchapi","provider_competition_id":str(lid)})
  payload=pitch(f"/leagues/{lid}/matches",{"season":season,"status":"all"})
  matches=rows(payload,("matches","fixtures","items","results"))
  table={}
  for match in matches:
   if not finished(match): continue
   hg,ag=score_of(match,"home"),score_of(match,"away")
   if hg is None or ag is None: continue
   teams={side:team_of(match,side) for side in ("home","away")}
   if not name_of(teams["home"]) or not name_of(teams["away"]): continue
   for side,other in (("home","away"),("away","home")):
    team=teams[side]; opponent=teams[other]
    nm=name_of(team)
    raw_team_id=pick(team,"id","team_id")
    provider_team_id=str(raw_team_id) if raw_team_id is not None else re.sub(r"[^a-z0-9]+","-",nm.casefold()).strip("-")
    club_catalog[provider_team_id]={"provider":"pitchapi","provider_club_id":provider_team_id,"name":nm,"short_name":pick(team,"short_name"),"country_code":target["country"],"logo_url":pick(team,"image_url","logo_url"),"active":True,"source_updated_at":datetime.now(timezone.utc).isoformat()}
    row=table.setdefault(nm,{"club_name":nm,"club_short_name":pick(team,"short_name"),"provider_club_id":provider_team_id,"logo_url":pick(team,"image_url","logo_url"),"played":0,"won":0,"drawn":0,"lost":0,"goals_for":0,"goals_against":0,"form_items":[]})
    gf,ga=(hg,ag) if side=="home" else (ag,hg)
    row["played"]+=1; row["goals_for"]+=gf; row["goals_against"]+=ga
    if gf>ga: row["won"]+=1; row["form_items"].append((pick(match,"time_utc","date") or "", "W"))
    elif gf==ga: row["drawn"]+=1; row["form_items"].append((pick(match,"time_utc","date") or "", "D"))
    else: row["lost"]+=1; row["form_items"].append((pick(match,"time_utc","date") or "", "L"))
  if not table:
   print("SIN RESULTADOS FINALIZADOS:",target["name"],season); continue
  ranked=sorted(table.values(),key=lambda x:(-(x["won"]*3+x["drawn"]),-(x["goals_for"]-x["goals_against"]),-x["goals_for"],x["club_name"].casefold()))
  for pos,row in enumerate(ranked,1):
   form=sorted(row.pop("form_items"),key=lambda x:str(x[0]))[-5:]
   row.update({"competition_slug":target["slug"],"competition_name":target["name"],"season":season,"position":pos,
     "goal_difference":row["goals_for"]-row["goals_against"],"points":row["won"]*3+row["drawn"],
     "form":"".join(x[1] for x in form),"source":"PitchAPI · clasificación calculada desde resultados","updated_at":datetime.now(timezone.utc).isoformat()})
   all_rows.append(row)
  print(f"{target['name']} {season}: {len(ranked)} clubes · {len(matches)} partidos en el feed.")
  time.sleep(.08)
 if not all_rows: raise RuntimeError("No se han obtenido clasificaciones; se conservan los datos anteriores.")
 # Resolver la imagen oficial de cada club mediante su endpoint de equipo.
 # La URL embebida en el feed de partidos puede ser una miniatura no pública.
 logo_ok=0
 for team_id,club in club_catalog.items():
  if not team_id.startswith("t_"): continue
  try:
   detail=pitch(f"/teams/{team_id}")
   image_url=pick(detail,"image_url","logo_url") if isinstance(detail,dict) else None
   if image_url and str(image_url).startswith("https://"):
    image_url=str(image_url)
    # Solo damos por resuelto el escudo si la API devuelve la ruta CDN documentada.
    if "cdn.pitchapi.dev/teams/" in image_url and "cdn.pitchapi.dev/images/teams/" not in image_url:
     club["logo_url"]=image_url
     logo_ok+=1
    elif club.get("name") in {"Barcelona","Real Madrid","Atlético Madrid","Manchester City","Liverpool"}:
     print("URL DE ESCUDO DEVUELTA POR /teams/{id}:",club.get("name"),image_url)
   elif club.get("name") in {"Barcelona","Real Madrid","Atlético Madrid","Manchester City","Liverpool"}:
    print("SIN URL DE ESCUDO EN /teams/{id}:",club.get("name"),str(detail)[:300])
  except Exception as exc:
   print("No se pudo resolver el escudo de",club.get("name"),":",str(exc)[:180])
 # Mantener exactamente la misma URL validada en la tabla de clasificación.
 logo_by_id={club["provider_club_id"]:club.get("logo_url") for club in club_catalog.values()}
 for row in all_rows:
  row["logo_url"]=logo_by_id.get(row.get("provider_club_id")) or row.get("logo_url")
 print(f"ESCUDOS CON CDN OFICIAL ACTUAL: {logo_ok}/{len(club_catalog)} mediante /v1/teams/{{id}}.")
 probe_logo_delivery(club_catalog)
 # Publicación por competición/temporada: primero borrar y luego insertar el lote completo.
 groups={}
 for row in all_rows: groups.setdefault((row["competition_slug"],row["season"]),[]).append(row)
 for (slug,season),items in groups.items():
  sb("football_standings","DELETE",{"competition_slug":f"eq.{slug}","season":f"eq.{season}"})
  for start in range(0,len(items),100):
   sb("football_standings","POST",{"on_conflict":"competition_slug,season,club_name"},items[start:start+100],"return=minimal")
 if competition_catalog:
  sb("career_competitions","POST",{"on_conflict":"slug"},competition_catalog,"resolution=merge-duplicates,return=minimal")
 if club_catalog:
  clubs=list(club_catalog.values())
  for start in range(0,len(clubs),100):
   sb("career_clubs","POST",{"on_conflict":"provider,provider_club_id"},clubs[start:start+100],"resolution=merge-duplicates,return=minimal")
 print("CLASIFICACIONES PUBLICADAS:",len(all_rows),"equipos; clubes del buscador sincronizados:",len(club_catalog))

if __name__=="__main__": main()
