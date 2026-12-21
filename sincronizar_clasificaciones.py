#!/usr/bin/env python3
"""Calcula clasificaciones reales a partir de resultados publicados por PitchAPI.

PitchAPI no ofrece un endpoint de tablas: las posiciones se calculan aquí
desde los partidos finalizados. No se fabrican resultados ni puntos.

Primera/Segunda RFEF: PitchAPI, Football-Data y SportAPI no cubren estas
competiciones (SportAPI comprobado el 2026-12-19: de España solo trae
LaLiga y LaLiga 2) y la cuota BDFutbol está agotada. Como respaldo sin
cuota se leen las tablas de clasificación de Wikipedia (CC BY-SA, que
cita a BeSoccer), validadas aritméticamente antes de publicar y sin
pisar una tabla BDFutbol fresca. Ver RFEF_BDFUTBOL_RUNBOOK.md.
"""
from __future__ import annotations
import os, re, time, unicodedata
from html.parser import HTMLParser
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
PITCH_QUOTA={}

TARGETS=[
 {"slug":"laliga","equipos":20,"name":"LaLiga","country":"ESP","countries":["ESP"],"tier":1,"terms":["laliga","la liga"]},
 {"slug":"laliga2","equipos":22,"name":"LaLiga Hypermotion","country":"ESP","countries":["ESP"],"tier":2,"terms":["laliga2","laliga 2","segunda division","segunda división"]},
 {"slug":"premier","equipos":20,"name":"Premier League","country":"ENG","countries":["ENG"],"tier":1,"terms":["premier league"]},
 {"slug":"championship","equipos":24,"name":"Championship","country":"ENG","countries":["ENG"],"tier":2,"terms":["championship"]},
 {"slug":"seriea","equipos":20,"name":"Serie A","country":"ITA","countries":["ITA"],"tier":1,"terms":["serie a"]},
 {"slug":"bundesliga","equipos":18,"name":"Bundesliga","country":"GER","countries":["GER","DEU"],"tier":1,"terms":["bundesliga"]},
 {"slug":"ligue1","equipos":18,"name":"Ligue 1","country":"FRA","countries":["FRA"],"tier":1,"terms":["ligue 1"]},
 {"slug":"primeiraliga","equipos":18,"name":"Primeira Liga","country":"POR","countries":["POR","PRT"],"tier":1,"terms":["primeira liga","liga portugal"]},
 {"slug":"eredivisie","equipos":18,"name":"Eredivisie","country":"NED","countries":["NED","NLD"],"tier":1,"terms":["eredivisie"]},
]
def unwrap(x:Any)->Any:
 if isinstance(x,dict):
  if x.get("error"): raise RuntimeError(str(x["error"]))
  return x.get("data",x)
 return x

def pitch(path:str,params:dict[str,str]|None=None)->Any:
 # Reintentos ante 429/5xx transitorios: un solo fallo dejaba la
 # tabla sin refrescar hasta el siguiente cron (4 h después).
 r=None
 for intento in range(3):
  r=SESSION.get(BASE+path,params=params,timeout=TIMEOUT)
  if r.status_code not in (429,500,502,503,504) or intento==2:
   break
  espera=min(int(r.headers.get("Retry-After","5") or 5),60) \
   if r.status_code==429 else 5*(intento+1)
  time.sleep(espera)
 r.raise_for_status()
 # PitchAPI publica la cuota restante en cabeceras; se registra para
 # comprobar el consumo real de cada sincronización en los logs de Actions.
 for header,key in (("X-Quota-Limit","limit"),("X-Quota-Remaining","remaining"),("X-Quota-Reset","reset")):
  value=r.headers.get(header)
  if value is not None: PITCH_QUOTA[key]=value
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




# --- Respaldo RFEF sin cuota: tablas de Wikipedia validadas ---
RFEF_WIKI=[
 {"pagina":"Primera Federación {temporada}","grupos":2,"equipos":20,
  "slugs":["primera-rfef-g1","primera-rfef-g2"],
  "nombres":["Primera RFEF · Grupo 1","Primera RFEF · Grupo 2"]},
 {"pagina":"Segunda Federación {temporada}","grupos":5,"equipos":18,
  "slugs":[f"segunda-rfef-g{i}" for i in range(1,6)],
  "nombres":[f"Segunda RFEF · Grupo {i}" for i in range(1,6)]},
]

class _TablasWiki(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True)
  self.tablas=[];self._pila=[];self._fila=None;self._celda=None
 def handle_starttag(self,tag,attrs):
  if tag=="table": self._pila.append([])
  elif tag=="tr" and self._pila: self._fila=[]
  elif tag in ("td","th") and self._fila is not None: self._celda=[]
 def handle_data(self,data):
  if self._celda is not None: self._celda.append(data)
 def handle_endtag(self,tag):
  if tag in ("td","th") and self._celda is not None:
   self._fila.append(re.sub(r"\s+"," ","".join(self._celda)).strip());self._celda=None
  elif tag=="tr" and self._fila is not None:
   if self._fila and self._pila: self._pila[-1].append(self._fila)
   self._fila=None
  elif tag=="table" and self._pila:
   self.tablas.append(self._pila.pop())

def _entero(texto):
 limpio=str(texto or "").replace("−","-").replace("+","").strip()
 m=re.search(r"-?\d+",limpio)
 return int(m.group()) if m else None

def _tablas_clasificacion(html,equipos):
 parser=_TablasWiki();parser.feed(html)
 tablas=[]
 for tabla in parser.tablas:
  inicio=None
  for indice,fila in enumerate(tabla[:4]):
   cabecera=" ".join(fila).lower()
   if "equipo" in cabecera and ("pts" in cabecera or "puntos" in cabecera) \
      and ("pj" in cabecera or "partidos" in cabecera):
    inicio=indice+1;break
  if inicio is None: continue
  filas=[]
  for fila in tabla[inicio:]:
   if len(fila)<10: continue
   desplazamiento=1 if re.search(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]",fila[1]) else 2
   if len(fila)<9+desplazamiento: continue
   pos=_entero(fila[0])
   pts,pj,g,e,per,gf,gc,dif=(_entero(fila[desplazamiento+i]) for i in range(1,9))
   nombre=re.sub(r"\s+"," ",fila[desplazamiento]).strip(" *")
   if None in (pos,pts,pj,g,e,per,gf,gc) or not nombre: continue
   # PJ debe cuadrar; los puntos pueden ser menos por sanción federativa.
   if pj!=g+e+per or pts>3*g+e: continue
   filas.append({"position":pos,"club_name":nombre,"points":pts,"played":pj,
    "won":g,"drawn":e,"lost":per,"goals_for":gf,"goals_against":gc,
    "goal_difference":gf-gc})
  if len(filas)==equipos and [f["position"] for f in filas]==list(range(1,equipos+1)) \
     and all(filas[i]["points"]>=filas[i+1]["points"] for i in range(equipos-1)):
   tablas.append(filas)
 return tablas

# Alias cerrados RFEF: nombre en la tabla (Wikipedia/BDFutbol) ->
# nombre del club en career_clubs, para que clasificaciones.html y
# equipo.html enlacen la ficha de los 130 clubes. Verificado contra
# Supabase el 2026-12-19: enlazaban 126/130; faltaban Barça Atlètic,
# C. A. Osasuna Promesas, U. D. Logroñés "B" y Atlético Albacete.
# Sin matching difuso: SD Logroñés != UD Logroñés.
ALIAS_RFEF={
 "Barça Atlètic":"Barcelona Atlètic",
 "C. A. Osasuna Promesas":"Osasuna B",
 'U. D. Logroñés "B"':"UD Logroñés B",
 "Atlético Albacete":"Albacete B",
 # Nombres cortos BDFutbol -> club semilla (misma lista que
 # sincronizar_bdfutbol.RFEF_CLUB_ALIASES).
 "Lugo":"CD Lugo","Bilbao Athletic":"Athletic Club 'B'",
 "Avilés Industrial":"Real Avilés Industrial","Mérida AD":"AD Mérida",
 "Real Unión":"Real Unión Club","Mirandés":"CD Mirandés",
 "Pontevedra":"Pontevedra CF","Ponferradina":"SD Ponferradina",
 "Racing de Ferrol":"Racing Club Ferrol","Barakaldo":"Barakaldo CF",
 "Cultural Leonesa":"CyD Leonesa","Zamora":"Zamora CF",
 "Cacereño":"CP Cacereño","Unionistas de Salamanca":"Unionistas de Salamanca CF",
 "Deportivo Fabril":"RC Deportivo Fabril","Arenas de Getxo":"Arenas Club",
 "Zaragoza":"Real Zaragoza","Alcorcón":"AD Alcorcón",
 "Villarreal B":"Villarreal CF 'B'","Murcia":"Real Murcia CF",
 "Hércules":"Hércules de Alicante CF","Antequera":"Antequera CCF",
 "Jaén":"Real Jaén CF","Sant Andreu":"UE Sant Andreu",
 "Huesca":"SD Huesca","Europa":"CE Europa","Algeciras":"Algeciras CF",
 "Teruel":"CD Teruel","Rayo Majadahonda":"CF Rayo Majadahonda",
 "Juventud de Torremolinos":"Juventud de Torremolinos CF",
}
def _canonico_rfef(nombre):
 return ALIAS_RFEF.get(str(nombre or "").strip(),str(nombre or "").strip())

def _clave_club(nombre):
 texto=unicodedata.normalize("NFKD",str(nombre or "").lower())
 texto="".join(c for c in texto if not unicodedata.combining(c))
 tokens=[x for x in re.findall(r"[a-z0-9]+",texto)
         if x not in {"cd","ud","ad","sd","rc","cp","cf","fc","sc","rsd","club"}]
 return tokens

def _emparejar(nombre,existentes):
 clave=_clave_club(nombre)
 canonico=_clave_club(_canonico_rfef(nombre))
 for fila in existentes:
  if _clave_club(fila.get("club_name")) in (clave,canonico): return fila
  if _clave_club(fila.get("club_short_name")) in (clave,canonico): return fila
 candidatos=[f for f in existentes
  if set(_clave_club(f.get("club_name")))<=set(clave) or set(clave)<=set(_clave_club(f.get("club_name")))]
 return candidatos[0] if len(candidatos)==1 else None

def sincronizar_rfef_wikipedia():
 ahora=datetime.now(timezone.utc)
 inicio=ahora.year if ahora.month>=7 else ahora.year-1
 temporada=f"{inicio}-{str(inicio+1)[-2:]}"
 for comp in RFEF_WIKI:
  try:
   _sincronizar_comp_rfef(comp,temporada,ahora)
  except Exception as exc:
   # Antes un fallo de Primera (red/Wikipedia) abortaba toda la
   # funcion y Segunda tampoco se refrescaba: ambas tablas se
   # quedaron con el sello de las 13:07 pese al cron de 4 h
   # (2026-12-19, PitchAPI si avanzo a las 21:23).
   print(f"RFEF {comp['pagina']}: no sincronizada ({str(exc)[:300]}); se conserva la tabla actual y se sigue con la siguiente.")

def _sincronizar_comp_rfef(comp,temporada,ahora):
  pagina=comp["pagina"].format(temporada=temporada)
  r=requests.get("https://es.wikipedia.org/w/api.php",params={
   "action":"parse","page":pagina,"prop":"text","format":"json","formatversion":"2"},
   headers={"User-Agent":"PelotaCalienteBot/1.0 (+https://alextheswimer2000-hub.github.io/pelota-caliente/)"},
   timeout=35)
  r.raise_for_status()
  html=((r.json().get("parse") or {}).get("text") or "")
  tablas=_tablas_clasificacion(html,comp["equipos"])
  diagnostico=(f"HTTP {r.status_code}, {len(html)} caracteres, "
               f"{len(tablas)} tablas de {comp['equipos']} equipos válidas "
               f"(grupos esperados {comp['grupos']})")
  print(f"RFEF Wikipedia: {pagina} {diagnostico}.")
  try:
   sb("career_competition_data_sources","POST",
      {"on_conflict":"competition_slug,source_key"},
      {"competition_slug":comp["slugs"][0].rsplit("-g",1)[0],
       "source_key":"wikipedia_respaldo",
       "source_name":"Wikipedia (CC BY-SA) · tabla citada de BeSoccer",
       "source_type":"external","scope":"clasificaciones",
       "access_status":"fallback_active","priority":50,
       "evidence_url":"https://es.wikipedia.org/wiki/"+pagina.replace(" ","_"),
       "notes":f"Respaldo sin cuota BDFutbol. Última comprobación: {diagnostico}.",
       "updated_at":ahora.isoformat()},
      "resolution=merge-duplicates,return=minimal")
  except Exception as exc:
   print("RFEF: no se pudo guardar el diagnóstico:",str(exc)[:200])
  if len(tablas)<comp["grupos"]:
   print("RFEF Wikipedia: tablas insuficientes; no se publica esta competición.")
   return
  tablas=tablas[:comp["grupos"]]
  for slug,nombre_comp,filas in zip(comp["slugs"],comp["nombres"],tablas):
   try:
    _publicar_grupo_rfef(slug,nombre_comp,filas,temporada,ahora)
   except Exception as exc:
    print(f"RFEF {slug}: no publicado ({str(exc)[:300]}); se conserva la tabla actual.")

def _publicar_grupo_rfef(slug,nombre_comp,filas,temporada,ahora):
   existentes=sb("football_standings","GET",{
    "select":"club_name,club_short_name,provider_club_id,logo_url,played,form,source,updated_at",
    "competition_slug":f"eq.{slug}","season":f"eq.{temporada}"}) or []
   jugados_wiki=sum(f["played"] for f in filas)
   jugados_actual=sum(int(f.get("played") or 0) for f in existentes)
   if existentes and jugados_wiki<jugados_actual:
    print(f"RFEF {slug}: Wikipedia va por detrás ({jugados_wiki}<{jugados_actual} "
          "partidos); se conserva la tabla actual.")
    return
   # No pisar BDFutbol fresco con el mismo avance: es la fuente preferente.
   fuentes={str(f.get("source") or "") for f in existentes}
   if existentes and jugados_wiki==jugados_actual and any("BDFutbol" in f for f in fuentes):
    try:
     ultima=max(datetime.fromisoformat(str(f["updated_at"]).replace("Z","+00:00"))
                for f in existentes if f.get("updated_at"))
     if (ahora-ultima).total_seconds()<24*3600:
      print(f"RFEF {slug}: BDFutbol fresco con el mismo avance; no se pisa.")
      return
    except (TypeError,ValueError):
     pass
   filas_publicar=[];nombres_usados=set()
   for fila in filas:
    previa=_emparejar(fila["club_name"],existentes)
    nombre_final=(previa or {}).get("club_name") or fila["club_name"]
    if nombre_final in nombres_usados:
     nombre_final=fila["club_name"]
    nombres_usados.add(nombre_final)
    filas_publicar.append({
     "competition_slug":slug,"competition_name":nombre_comp,"season":temporada,
     "position":fila["position"],
     # Nombre/escudo previos si el club ya existía: no romper fichas ni logos.
     "club_name":nombre_final,
     # Nombre canónico en career_clubs si hay alias: es la llave que
     # usa clasificaciones.html para enlazar la ficha del club.
     "club_short_name":(_canonico_rfef(fila["club_name"])
       if _canonico_rfef(fila["club_name"])!=fila["club_name"]
       else (previa or {}).get("club_short_name")),
     "provider_club_id":(previa or {}).get("provider_club_id"),
     "logo_url":(previa or {}).get("logo_url"),
     "played":fila["played"],"won":fila["won"],"drawn":fila["drawn"],
     "lost":fila["lost"],"goals_for":fila["goals_for"],
     "goals_against":fila["goals_against"],
     "goal_difference":fila["goal_difference"],"points":fila["points"],
     # La forma previa solo vale si el club no ha jugado mas:
     # con jornadas nuevas seria una racha vieja pintada como
     # actual (Wikipedia no trae la columna de forma).
     "form":((previa or {}).get("form") or "")
      if previa and int(previa.get("played") or 0)>=fila["played"] else "",
     "source":"Wikipedia (CC BY-SA) · tabla citada de BeSoccer; respaldo sin cuota BDFutbol",
     "updated_at":ahora.isoformat()})
   sb("football_standings","POST",{"on_conflict":"competition_slug,season,club_name"},
      filas_publicar,"resolution=merge-duplicates,return=minimal")
   sb("football_standings","DELETE",{"competition_slug":f"eq.{slug}","season":f"eq.{temporada}","updated_at":f"lt.{ahora.isoformat()}"})
   print(f"RFEF {slug} {temporada}: {len(filas_publicar)} equipos desde Wikipedia "
         f"({jugados_wiki} partidos acumulados).")


def sincronizar_porra()->None:
 # La porra vive en public.porra_matches y sincronizar_porra.py no
 # tenia workflow propio (la integracion de GitHub no puede tocar
 # workflows): en produccion quedo congelada el 2026-12-19 y el
 # ranking no cerraba los partidos jugados desde entonces. Este
 # workflow ya corre cada 4 h con los secretos de Supabase y el
 # checkout trae datos_marcadores.json publicado, asi que la porra
 # se sincroniza aqui, antes que las clasificaciones.
 import json
 from pathlib import Path
 import sincronizar_porra as porra
 payload=json.loads(Path("datos_marcadores.json").read_text(encoding="utf-8"))
 rows=porra.build_rows(payload.get("partidos") or [])
 if not rows: raise RuntimeError("Porra: ningun partido valido en datos_marcadores.json; no se toca porra_matches.")
 sent=porra.upsert_rows(rows,SB,SB_KEY)
 finished=sum(1 for r in rows if r["status"]=="FINISHED" and r["home_goals"] is not None)
 print(f"PORRA SINCRONIZADA: {sent} partidos ({finished} finalizados con resultado).")

def main()->None:
 porra_error=None
 try:
  sincronizar_porra()
 except Exception as exc:
  # No tumba las clasificaciones, pero el workflow debe quedar en
  # rojo al final: una porra congelada en silencio fue el defecto.
  porra_error=exc
  print("PORRA NO SINCRONIZADA:",str(exc)[:300])
 try:
  sincronizar_rfef_wikipedia()
 except Exception as exc:
  # El respaldo RFEF nunca debe tumbar las clasificaciones PitchAPI.
  print('RFEF Wikipedia no disponible; se conservan las tablas actuales:',str(exc)[:300])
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
  # Un equipo sin partidos finalizados no entra en `table`: publicar
  # así dejaría una tabla incompleta pisando la buena anterior.
  esperados=target.get("equipos") or 0
  if esperados and len(table)<esperados:
   print(f"{target['name']}: tabla incompleta ({len(table)}/{esperados} clubes con resultados); se conserva la anterior.")
   continue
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
 # El feed de partidos ya trae image_url. El endpoint de cada club devolvía
 # la misma URL antigua y añadía 178 peticiones innecesarias cada cuatro horas.
 # Conservamos esa URL y comprobamos solo cinco ejemplos contra el CDN.
 logo_ok=sum(1 for club in club_catalog.values()
             if str(club.get("logo_url") or "").startswith("https://"))
 # Mantener exactamente la misma URL validada en la tabla de clasificación.
 logo_by_id={club["provider_club_id"]:club.get("logo_url") for club in club_catalog.values()}
 for row in all_rows:
  row["logo_url"]=logo_by_id.get(row.get("provider_club_id")) or row.get("logo_url")
 print(f"ESCUDOS CON URL HTTPS RECIBIDA DEL FEED: {logo_ok}/{len(club_catalog)}.")
 probe_logo_delivery(club_catalog)
 # Publicación por competición/temporada: primero borrar y luego insertar el lote completo.
 groups={}
 for row in all_rows: groups.setdefault((row["competition_slug"],row["season"]),[]).append(row)
 for (slug,season),items in groups.items():
  # Primero upsert y después borrar las filas que ya no vienen: el
  # orden anterior (DELETE+POST) dejaba la tabla vacía o a medias
  # para quien entrara en ese momento, y perdida si el POST fallaba.
  sello=min(str(i.get("updated_at") or "") for i in items)
  for start in range(0,len(items),100):
   sb("football_standings","POST",{"on_conflict":"competition_slug,season,club_name"},items[start:start+100],"resolution=merge-duplicates,return=minimal")
  if sello:
   sb("football_standings","DELETE",{"competition_slug":f"eq.{slug}","season":f"eq.{season}","updated_at":f"lt.{sello}"})
 if competition_catalog:
  sb("career_competitions","POST",{"on_conflict":"slug"},competition_catalog,"resolution=merge-duplicates,return=minimal")
 if club_catalog:
  clubs=list(club_catalog.values())
  for start in range(0,len(clubs),100):
   sb("career_clubs","POST",{"on_conflict":"provider,provider_club_id"},clubs[start:start+100],"resolution=merge-duplicates,return=minimal")
 if PITCH_QUOTA:
  print("PITCHAPI CUOTA:",PITCH_QUOTA.get("remaining","?"),"/",PITCH_QUOTA.get("limit","?"),"restantes · reset:",PITCH_QUOTA.get("reset","no indicado"))
 print("CLASIFICACIONES PUBLICADAS:",len(all_rows),"equipos; clubes del buscador sincronizados:",len(club_catalog))
 if porra_error is not None:
  raise RuntimeError(f"Clasificaciones publicadas, pero la porra no se sincronizo: {porra_error}")

if __name__=="__main__": main()
