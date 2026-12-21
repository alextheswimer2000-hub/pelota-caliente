#!/usr/bin/env python3
"""Sincroniza partidos y clasificaciones desde Football-Data.org.
El token solo se lee desde el entorno; nunca se escribe en los JSON.
"""
import json
import os
import re
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

TOKEN = os.environ["FOOTBALL_DATA_TOKEN"].strip()
BASE = "https://api.football-data.org/v4"
HEADERS = {"X-Auth-Token": TOKEN, "User-Agent": "PelotaCaliente/1.0"}
# Cobertura incluida en el plan gratuito de football-data.org.
COMPETITIONS = [
    ("PL", "Premier League", "Liga"),
    ("PD", "LaLiga", "Liga"),
    ("CL", "Champions League", "Copa"),
    ("BL1", "Bundesliga", "Liga"),
    ("SA", "Serie A", "Liga"),
    ("FL1", "Ligue 1", "Liga"),
    ("DED", "Eredivisie", "Liga"),
    ("ELC", "Championship", "Liga"),
    ("PPL", "Primeira Liga", "Liga"),
    ("BSA", "Brasileirao", "Liga"),
    ("WC", "Mundial", "Torneo"),
    ("EC", "Eurocopa", "Torneo"),
]
# Torneos de selecciones: solo existen en su año. Consultar WC/EC
# en temporadas sin torneo devolvía 404 en cada ejecución (3
# llamadas y ~19 s de espera por la cadencia de la API, errores
# publicados en los JSON el 2026-12-19).
ANIOS_TORNEO = {"WC": (2026, 2030, 2034), "EC": (2028, 2032, 2036)}


def temporadas_a_consultar(code, seasons):
    """Temporadas con torneo para WC/EC; todas para el resto."""
    if code not in ANIOS_TORNEO:
        return list(seasons)
    return [s for s in seasons if s in ANIOS_TORNEO[code]]


def conservar_tablas_anteriores(tables, previous):
    """Si una liga falla esta pasada, conserva su tabla anterior.

    Antes una pasada parcial publicaba clasificaciones sin esa
    liga hasta la siguiente ejecución (3 h después).
    """
    presentes = {row.get("codigo_competicion") for row in tables}
    return tables + [row for row in previous
                     if row.get("codigo_competicion") not in presentes]


def _tokens_equipo(nombre):
    texto = unicodedata.normalize(
        "NFKD", str(nombre or "")).encode(
        "ascii", "ignore").decode().lower()
    return {p for p in re.findall(r"[a-z0-9]+", texto)
            if p not in ("fc", "cf", "rcd", "rc", "ca", "cd", "ud", "sd",
                         "club", "real", "de", "la", "el", "los", "las",
                         "balompie", "futbol")}


def _mismo_equipo(a, b):
    ta, tb = _tokens_equipo(a), _tokens_equipo(b)
    return bool(ta and tb and (ta <= tb or tb <= ta))


def _fecha_partido(partido):
    try:
        return datetime.fromisoformat(
            str(partido.get("fecha", "")).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


# BDFutbol publica LaLiga y Segunda con la jornada entera el domingo a
# las 11:00 UTC (12:00 peninsular): es una hora de jornada, no el
# horario real. En LaLiga Football-Data sí trae día y hora reales, así
# que el duplicado BDFutbol creaba partidos fantasma el domingo (el
# 2026-12-20 salían Barça-Real Sociedad y Osasuna-Villarreal ya
# jugados el 19, y Athletic-Betis antes de jugarse el 21). En Segunda
# no hay otra fuente: se conserva el partido marcando la hora como no
# confirmada para no inventar un horario.
def ventana_marcadores(matches, extra, ahora):
    """Ventana ligera [-14, +21] días sin duplicados entre fuentes.

    Football-Data manda en LaLiga (día/hora reales); del duplicado
    BDFutbol solo se heredan el estadio y, si Football-Data aún no
    trae el resultado, los goles de un partido ya finalizado.
    """
    lo, hi = ahora - timedelta(days=14), ahora + timedelta(days=21)
    fields = ["id", "competicion", "fecha", "estado", "local", "visitante",
              "escudo_local", "escudo_visitante", "goles_local",
              "goles_visitante", "jornada", "estadio", "fuente"]
    # Relleno de escudos: la fuente española (BDFutbol) no trae escudos;
    # se completan desde el catálogo Football-Data por nombre normalizado.
    def norm(s):
        t = unicodedata.normalize("NFKD", str(s or "")).encode(
            "ascii", "ignore").decode().lower()
        t = re.sub(r"\b(fc|cf|rcd|rc|ca|cd|ud|sd|club|balompie|futbol|"
                   r"de|la|el|los|las)\b", " ", t)
        return re.sub(r"[^a-z0-9]", "", t)

    crests = {}
    for m in matches:
        for n, c in ((m.get("local"), m.get("escudo_local")),
                     (m.get("visitante"), m.get("escudo_visitante"))):
            if n and c:
                crests.setdefault(norm(n), c)
    for a, b in (("rayovallecano", "rayovallecanomadrid"),
                 ("deportivoacoruna", "deportivocoruna"),
                 ("betis", "realbetis"),
                 ("espanyol", "espanyolbarcelona")):
        if a not in crests and b in crests:
            crests[a] = crests[b]

    laliga = [m for m in matches
              if m.get("codigo_competicion") == "PD"
              or m.get("competicion") in ("Primera Division", "LaLiga")]
    slim = {}
    for es_extra, m in [(False, m) for m in matches] + \
            [(True, m) for m in extra]:
        kickoff = _fecha_partido(m)
        if kickoff is None or not lo <= kickoff <= hi:
            continue
        fila = {f: m.get(f) for f in fields}
        if es_extra:
            if not fila.get("escudo_local"):
                fila["escudo_local"] = crests.get(norm(m.get("local")))
            if not fila.get("escudo_visitante"):
                fila["escudo_visitante"] = crests.get(
                    norm(m.get("visitante")))
            if m.get("competicion") == "Spanish First Division" \
                    or m.get("codigo_competicion") == "BDF_spain-1":
                contraparte = None
                for pd in laliga:
                    fecha_pd = _fecha_partido(pd)
                    if fecha_pd is None:
                        continue
                    if abs((fecha_pd - kickoff).days) <= 4 \
                            and _mismo_equipo(m.get("local"),
                                              pd.get("local")) \
                            and _mismo_equipo(m.get("visitante"),
                                              pd.get("visitante")):
                        contraparte = pd
                        break
                if contraparte is not None:
                    if not contraparte.get("estadio") and m.get("estadio"):
                        contraparte["estadio"] = m["estadio"]
                    if contraparte.get("goles_local") is None \
                            and m.get("goles_local") is not None \
                            and str(m.get("estado", "")).upper() \
                            == "FINISHED":
                        contraparte["goles_local"] = m["goles_local"]
                        contraparte["goles_visitante"] = \
                            m.get("goles_visitante")
                        contraparte["estado"] = "FINISHED"
                    continue
            # Todo lo programado de BDFutbol a las 11:00 UTC es hora
            # de jornada (Segunda y RFEF: 81/81 y 135/135 así el
            # 2026-12-19; los finalizados sí traen hora real variada).
            if str(m.get("estado", "")).upper() not in (
                        "FINISHED", "AWARDED", "CANCELLED") \
                    and kickoff.hour == 11 and kickoff.minute == 0 \
                    and "cup" not in str(
                        m.get("competicion", "")).lower():
                fila["hora_confirmada"] = False
        clave = str(m.get("id") or (m.get("fecha"), m.get("local"),
                                    m.get("visitante")))
        slim[clave] = fila
    # El estadio heredado puede llegar tras pintar la fila PD.
    for m in laliga:
        fila = slim.get(str(m.get("id")))
        if fila is not None and m.get("estadio") \
                and not fila.get("estadio"):
            fila["estadio"] = m["estadio"]
        if fila is not None and fila.get("goles_local") is None \
                and m.get("goles_local") is not None:
            fila["goles_local"] = m["goles_local"]
            fila["goles_visitante"] = m.get("goles_visitante")
            fila["estado"] = m.get("estado")
    # Estado-fecha coherente: un partido programado cuya hora
    # ya pasó hace más de 3 h y sin goles no es «PRÓXIMO» en
    # marcadores (2026-12-20: 77 de Segunda/RFEF con la fuente
    # española congelada al 18 y 4 de Premier TIMED de las
    # 14:00 UTC seguían como por jugar de madrugada; la clase
    # del defecto Eredivisie de 119 partidos). No se inventa
    # el resultado: pasa a SIN_RESULTADO y la portada lo pinta
    # «POR CONFIRMAR» hasta que la fuente traiga el marcador.
    for fila in slim.values():
        if str(fila.get("estado", "")).upper() in (
                "SCHEDULED", "TIMED") \
                and fila.get("goles_local") is None:
            kickoff = _fecha_partido(fila)
            if kickoff is not None and \
                    kickoff < ahora - timedelta(hours=3):
                fila["estado"] = "SIN_RESULTADO"
    # Caducidad del SIN_RESULTADO envejecido: la fuente española
    # (BDFutbol, cuota RapidAPI agotada y datos congelados desde
    # el 2026-12-18) dejaba fantasmas de hace más de una semana
    # en marcadores (Zamora-Barakaldo del 2026-12-13 seguía «SIN
    # ACT.» el 21, dentro de la ventana de 14 días). Pasados
    # 7 días sin resultado confirmado el partido sale de la
    # ventana ligera en vez de pintarse como pendiente eterno;
    # no se inventa el marcador y el histórico completo sigue
    # en datos_futbol_espanol.json. Los recientes (la jornada
    # del 2026-12-20, 76 partidos) se quedan como POR CONFIRMAR
    # hasta que la fuente vuelva.
    corte_sin_resultado = ahora - timedelta(days=7)
    filas = [fila for fila in slim.values()
             if not (fila.get("estado") == "SIN_RESULTADO"
                     and (_fecha_partido(fila) or ahora)
                     < corte_sin_resultado)]
    return sorted(filas, key=lambda x: x.get("fecha") or "")


SESSION = requests.Session()
SESSION.headers.update(HEADERS)
LAST_CALL = 0.0


def api(path, params=None):
    global LAST_CALL
    wait = 6.3 - (time.monotonic() - LAST_CALL)
    if wait > 0:
        time.sleep(wait)
    response = SESSION.get(BASE + path, params=params, timeout=40)
    LAST_CALL = time.monotonic()
    # Reintento ante 429 y 5xx transitorios: un solo 502 dejaba la
    # clasificación sin refrescar hasta el siguiente cron (3 h).
    for intento in range(2):
        if response.status_code not in (429, 500, 502, 503, 504):
            break
        espera = max(10, int(response.headers.get("Retry-After", "10"))) \
            if response.status_code == 429 else 10 * (intento + 1)
        time.sleep(espera)
        response = SESSION.get(BASE + path, params=params, timeout=40)
        LAST_CALL = time.monotonic()
    response.raise_for_status()
    return response.json()


def main():
    now = datetime.now(timezone.utc)
    calendar_year = int(os.getenv("CALENDAR_YEAR", str(now.year)))
# Cubre el año natural actual y el siguiente para incluir el tramo completo
    # de la temporada europea (por ejemplo, agosto 2026 a mayo 2027).
    date_from = f"{calendar_year}-01-01"
    date_to = f"{calendar_year + 1}-12-31"
    seasons = (calendar_year - 1, calendar_year)
    print(f"RANGO DE CALENDARIO: {date_from} a {date_to} · temporadas {seasons[0]}/{seasons[1]}")
    matches, tables, available, available_tablas = [], [], [], []
    errors = []

    for code, label, kind in COMPETITIONS:
        competition_ok = False
        # Un año natural atraviesa dos temporadas deportivas: p. ej. enero-junio
        # pertenece a la temporada iniciada el año anterior y agosto-diciembre a la actual.
        for season_year in temporadas_a_consultar(code, seasons):
            try:
                payload = api(f"/competitions/{code}/matches", {
                    "season": season_year,
                    "dateFrom": date_from,
                    "dateTo": date_to
                })
                for item in payload.get("matches", []):
                    score = item.get("score") or {}
                    full = score.get("fullTime") or {}
                    home = item.get("homeTeam") or {}
                    away = item.get("awayTeam") or {}
                    matches.append({
                        "id": item.get("id"),
                        "competicion": (item.get("competition") or {}).get("name", label),
                        "codigo_competicion": code,
                        "tipo_competicion": kind,
                        "fecha": item.get("utcDate"),
                        "estado": item.get("status"),
                        "local": home.get("name") or home.get("shortName") or "Por confirmar",
                        "visitante": away.get("name") or away.get("shortName") or "Por confirmar",
                        "escudo_local": home.get("crest"),
                        "escudo_visitante": away.get("crest"),
                        "goles_local": full.get("home"),
                        "goles_visitante": full.get("away"),
                        "jornada": item.get("matchday"),
                        "estadio": (item.get("venue") or ""),
                        "fuente": "Football-Data.org"
                    })
                competition_ok = True
            except Exception as exc:
                errors.append(f"{code} temporada {season_year}: {type(exc).__name__}: {exc}")
                print(f"AVISO {code} temporada {season_year}: {exc}")
        if competition_ok:
            available.append(code)

        # Las tablas son actuales; solo existen para competiciones con formato de liga.
        # CL (Copa) y WC (Torneo) se consultan para partidos, no
        # para clasificación: declararlas en
        # competiciones_consultadas de datos_clasificaciones.json
        # prometía tablas que nunca se publican (2026-12-21:
        # 11 consultadas, 9 con tabla, errores []).
        if kind == "Liga":
            available_tablas.append(code)
            try:
                payload = api(f"/competitions/{code}/standings")
                for group in payload.get("standings", []):
                    # Solo la tabla total: si la API añade HOME/AWAY,
                    # mezclarlas duplicaría equipos en el respaldo.
                    if str(group.get("type") or "TOTAL").upper() != "TOTAL":
                        continue
                    for row in group.get("table", []):
                        team = row.get("team") or {}
                        tables.append({
                            "codigo_competicion": code,
                            "competicion": (payload.get("competition") or {}).get("name", label),
                            "temporada": (payload.get("season") or {}).get("startDate", "")[:4],
                            "grupo": group.get("group"),
                            "tipo_tabla": group.get("type"),
                            "posicion": row.get("position"),
                            "equipo": team.get("name") or team.get("shortName"),
                            "escudo": team.get("crest"),
                            "jugados": row.get("playedGames"),
                            "ganados": row.get("won"),
                            "empatados": row.get("draw"),
                            "perdidos": row.get("lost"),
                            "goles_favor": row.get("goalsFor"),
                            "goles_contra": row.get("goalsAgainst"),
                            "diferencia": row.get("goalDifference"),
                            "puntos": row.get("points"),
                            "forma": row.get("form"),
                            "fuente": "Football-Data.org"
                        })
            except Exception as exc:
                errors.append(f"{code} clasificación: {type(exc).__name__}: {exc}")
                print(f"AVISO {code} clasificación: {exc}")

    # Conserva el histórico ya descargado y actualiza por ID los partidos consultados.
    previous_path = Path("datos_deportivos.json")
    if previous_path.exists():
        try:
            previous_payload = json.loads(previous_path.read_text(encoding="utf-8"))
            previous_matches = previous_payload.get("partidos", [])
            merged = {}
            for item in previous_matches + matches:
                key = str(item.get("id") or (
                    f"{item.get('codigo_competicion')}:{item.get('fecha')}:"
                    f"{item.get('local')}:{item.get('visitante')}"
                ))
                merged[key] = item
            matches = list(merged.values())
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Histórico anterior no fusionado: {type(exc).__name__}: {exc}")
            print(f"AVISO: {errors[-1]}")

    matches.sort(key=lambda x: x.get("fecha") or "")
    updated = now.isoformat()
    matches_doc = {
        "ultima_actualizacion": updated,
        "anio_calendario_consultado": calendar_year,
        "temporadas_consultadas": list(seasons),
        "rango_consultado": {"desde": date_from, "hasta": date_to},
        "proveedor": "Football-Data.org",
        "retraso": "Los datos del plan gratuito pueden llegar con retraso; no es marcador en directo.",
        "competiciones_consultadas": available,
        "errores": errors,
        "partidos": matches
    }
    previous_tables_path = Path("datos_clasificaciones.json")
    if previous_tables_path.exists():
        try:
            previous_tables = json.loads(
                previous_tables_path.read_text(encoding="utf-8")
            ).get("clasificaciones", [])
            tables = conservar_tablas_anteriores(tables, previous_tables)
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Tablas anteriores no conservadas: {type(exc).__name__}: {exc}")
            print(f"AVISO: {errors[-1]}")
    tables_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "retraso": "Datos sujetos al retraso del plan gratuito.",
        "competiciones_consultadas": available_tablas,
        "errores": errors,
        "clasificaciones": tables
    }
    Path("datos_deportivos.json").write_text(
        json.dumps(matches_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    # Ventana reciente + próximos: el workflow publica datos_proximos.json
    # pero no datos_marcadores.json, así que este archivo es el respaldo
    # ligero que sí se actualiza. Incluye las últimas 36 h (con resultados
    # finales) para que un partido recién acabado no se quede en IN_PLAY
    # congelado en portada/marcadores si SportAPI falla.
    upcoming = []
    excluded_statuses = {"CANCELLED", "POSTPONED", "ABANDONED"}
    for match in matches:
        try:
            kickoff = datetime.fromisoformat(str(match.get("fecha", "")).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if kickoff >= now - timedelta(hours=36) and str(match.get("estado", "")).upper() not in excluded_statuses:
            upcoming.append(match)
    upcoming.sort(key=lambda item: item.get("fecha") or "")
    # Misma coherencia estado-fecha que ventana_marcadores,
    # sin mutar `matches` (datos_deportivos conserva el estado
    # del proveedor): copia solo la fila afectada.
    upcoming = [
        {**m, "estado": "SIN_RESULTADO"}
        if str(m.get("estado", "")).upper() in ("SCHEDULED", "TIMED")
        and m.get("goles_local") is None
        and datetime.fromisoformat(
            str(m.get("fecha", "")).replace("Z", "+00:00"))
        < now - timedelta(hours=3) else m
        for m in upcoming]
    recent = [m for m in upcoming if str(m.get("fecha", "")) < now.isoformat()][-200:]
    future = [m for m in upcoming if str(m.get("fecha", "")) >= now.isoformat()][:500]
    upcoming_doc = {
        "ultima_actualizacion": updated,
        "proveedor": "Football-Data.org",
        "total_partidos_disponibles": len(recent) + len(future),
        "partidos": recent + future,
    }
    Path("datos_proximos.json").write_text(
        json.dumps(upcoming_doc, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    # Ventana ligera para marcadores: evita descargar la temporada
    # completa (MB) en el móvil. ventana_marcadores deduplica el
    # LaLiga de BDFutbol (domingo 12:00 de jornada) contra el de
    # Football-Data (hora real) y marca la hora de Segunda como no
    # confirmada en vez de inventarla.
    _extra = []
    _spanish = Path("datos_futbol_espanol.json")
    if _spanish.exists():
        try:
            _extra = json.loads(
                _spanish.read_text(encoding="utf-8")).get("partidos", [])
        except (OSError, json.JSONDecodeError):
            _extra = []
    Path("datos_marcadores.json").write_text(
        json.dumps({"ultima_actualizacion": updated,
                    "ventana_dias": [-14, 21],
                    "partidos": ventana_marcadores(matches, _extra, now)},
                   ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    Path("datos_clasificaciones.json").write_text(
        json.dumps(tables_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"Partidos guardados: {len(matches)} | Filas de clasificación: {len(tables)}")
    if not matches and not tables:
        raise RuntimeError("La API no devolvió partidos ni clasificaciones; no se considera válida la sincronización.")


if __name__ == "__main__":
    main()
