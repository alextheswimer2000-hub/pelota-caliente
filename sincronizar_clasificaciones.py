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
from bs4 import BeautifulSoup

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
UNAVAILABLE={"slug":"primera-rfef","name":"Primera RFEF","country":"ESP","terms":[]}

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

def scrape_rfef_group(group_id:str,slug:str,label:str)->list[dict[str,Any]]:
 url="https://rfef.es/es/clasificacion"
 params={"competition":"33836088","group":group_id,"journey":"_none","season":"22"}
 response=requests.get(url,params=params,headers={"User-Agent":"Mozilla/5.0 PelotaCaliente/1.0 (+https://github.com/alextheswimer2000-hub/pelota-caliente)"},timeout=TIMEOUT)
 response.raise_for_status()
 soup=BeautifulSoup(response.text,"html.parser")
 print(f"DEBUG RFEF {label}: HTTP {response.status_code}; HTML {len(response.text)} chars; tablas {len(soup.select('table'))}; título {soup.title.get_text(strip=True) if soup.title else 'sin título'}")
 print("DEBUG RFEF SCRIPTS",[x.get("src") for x in soup.find_all("script",src=True)][-18:])
 print("DEBUG RFEF FORMS",[(x.get("id"),x.get("method"),x.get("action"),[(z.get("name"),[(o.get("value"),o.get_text(strip=True),o.has_attr("selected")) for o in z.find_all("option")[:4]]) for z in x.find_all("select")],[(z.get("name"),z.get("value"),z.get("type")) for z in x.find_all("input")]) for x in soup.find_all("form")])
 print("DEBUG RFEF IFRAMES",[(x.get("src"),x.get("id"),x.get("class")) for x in soup.find_all("iframe")])
 print("DEBUG RFEF CLASSES",[(x.name,x.get("id"),x.get("class")) for x in soup.find_all(True) if x.get("class") and any("classif" in str(k).casefold() or "stand" in str(k).casefold() for k in x.get("class"))][:25])
 for term in ("views/ajax","ajaxPageState","view-content","data-drupal-selector","api/"):
  pos=response.text.casefold().find(term.casefold())
  if pos>=0: print("DEBUG RFEF HTML",term,response.text[max(0,pos-180):pos+700].replace("\\n"," ")[:850])
 for term in ("CD Lugo","33836089","Clasificación","standings","dataLayer"):
  pos=response.text.casefold().find(term.casefold())
  if pos>=0: print("DEBUG RFEF CONTEXTO",term,response.text[max(0,pos-250):pos+700].replace("\\n"," ")[:950])
 found=[]
 for tr in soup.select("table tr"):
  cells=tr.find_all("td")
  if len(cells)<10: continue
  values=[cell.get_text(" ",strip=True) for cell in cells]
  if not values[0].strip().isdigit(): continue
  # Tabla oficial RFEF: posición, escudo, equipo, puntos, PJ, G, E, P, GF, GC.
  name=values[2].strip() if len(values)>2 else ""
  nums=values[3:10]
  if not name or len(nums)<7: continue
  try:
   position,points,played,won,drawn,lost,gf,ga=(int(values[i].replace(".","")) for i in (0,3,4,5,6,7,8,9))
  except (ValueError,IndexError):
   continue
  found.append({"competition_slug":slug,"competition_name":label,"season":"2026/2027","position":position,
   "provider_club_id":None,"club_name":name,"club_short_name":None,"logo_url":None,
   "played":played,"won":won,"drawn":drawn,"lost":lost,"goals_for":gf,"goals_against":ga,
   "goal_difference":gf-ga,"points":points,"form":None,"source":"RFEF · clasificación oficial",
   "updated_at":datetime.now(timezone.utc).isoformat()})
 if len(found)<18:
  raise RuntimeError(f"RFEF {label}: solo se han podido leer {len(found)} filas; no se publicará una tabla incompleta.")
 return found

def publish_rfef_groups()->None:
 groups=[("33836089","primera-rfef-g1","Primera RFEF · Grupo 1"),("33836090","primera-rfef-g2","Primera RFEF · Grupo 2")]
 comp_rows=[]
 club_rows={}
 for group_id,slug,label in groups:
  try:
   rows_rfef=scrape_rfef_group(group_id,slug,label)
  except Exception as exc:
   print("AVISO RFEF:",label,exc)
   continue
  sb("football_standings","DELETE",{"competition_slug":f"eq.{slug}","season":"eq.2026/2027"})
  sb("football_standings","POST",{"on_conflict":"competition_slug,season,club_name"},rows_rfef,"return=minimal")
  comp_rows.append({"slug":slug,"name":label,"country_code":"ESP","tier":3,"competition_type":"league","active":True,"provider":"rfef","provider_competition_id":group_id})
  for row in rows_rfef:
   cid=re.sub(r"[^a-z0-9]+","-",row["club_name"].casefold()).strip("-")
   club_rows[cid]={"provider":"rfef","provider_club_id":cid,"name":row["club_name"],"short_name":None,"country_code":"ESP","logo_url":None,"active":True,"source_updated_at":datetime.now(timezone.utc).isoformat()}
  print(f"{label}: {len(rows_rfef)} equipos leídos de la RFEF.")
 if comp_rows:
  sb("career_competitions","POST",{"on_conflict":"slug"},comp_rows,"resolution=merge-duplicates,return=minimal")
 if club_rows:
  clubs=list(club_rows.values())
  for start in range(0,len(clubs),100):
   sb("career_clubs","POST",{"on_conflict":"provider,provider_club_id"},clubs[start:start+100],"resolution=merge-duplicates,return=minimal")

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
 publish_rfef_groups()
 print("Primera RFEF: sincronización oficial por grupos desde la RFEF.")

if __name__=="__main__": main()
