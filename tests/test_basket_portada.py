"""Baloncesto/NBA vacíos en portada (2026-12-19).

Causas: (1) el recolector clasifica la NBA como deporte «baloncesto» y
competición «nba», pero la portada filtraba la sección NBA por deporte
«nba», que nunca existe; además un Real Madrid de ACB salía como
«laliga» y un traspaso NBA como «fichajes». (2) El top-100 puramente
cronológico abarca unas horas de fútbol y expulsaba siempre al
baloncesto (47 candidatas válidas, 0 en el JSON publicado).

actualizar_noticias.py es un script (se ejecuta al importarlo), así que
se extraen solo las funciones a probar con ast, como en
test_contenido_129.py.
Uso: python3 tests/test_basket_portada.py
"""
import ast
import re
import unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / "actualizar_noticias.py").read_text(encoding="utf-8")
tree = ast.parse(src)
want = {"clasificar_deporte", "clasificar", "_es_nba", "_es_acb", "_es_euroliga",
        "_es_baloncesto_sin_nba", "seleccionar_top_noticias"}
partes = [ast.get_source_segment(src, nodo) for nodo in tree.body
          if isinstance(nodo, ast.FunctionDef) and nodo.name in want]
assert len(partes) == len(want), "faltan funciones por extraer"
ns = {"re": re, "unicodedata": unicodedata}
exec("\n\n".join(partes), ns)
clasificar = ns["clasificar"]
clasificar_deporte = ns["clasificar_deporte"]
seleccionar = ns["seleccionar_top_noticias"]

# --- Clasificación: la competición debe decir baloncesto/nba ---
# Fuente NBA: aunque el titular no diga «NBA», la categoría manda.
assert clasificar("ESPN · NBA", "Lakers ganan a Celtics en el Garden",
                  "https://espn.com/nba/recap/_/id/1", "nba") == "nba"
# Traspaso NBA: no debe caer en «fichajes» (regla de fútbol).
assert clasificar("ESPN Deportes", "Traspaso bomba en la NBA: Doncic, a Lakers",
                  "https://espndeportes.espn.com/basquetbol/nba/nota/_/id/2",
                  "deportes") == "nba"
# Real Madrid de Euroliga: categoría propia, no «laliga» ni genérico.
assert clasificar("Eurohoops", "Real Madrid gana en la Euroliga al Fenerbahce",
                  "https://www.eurohoops.net/en/euroleague/1/",
                  "baloncesto") == "euroliga"
assert clasificar("BBC Sport · Baloncesto", "London Lions win at home",
                  "https://www.bbc.com/sport/basketball/articles/x",
                  "baloncesto") == "baloncesto"
# El deporte sigue siendo «baloncesto» también para la NBA (la portada
# ya separa por competición); no inventamos un deporte nuevo.
assert clasificar_deporte("ESPN · NBA", "Lakers ganan",
                          "https://espn.com/nba/x", "nba") == "baloncesto"
# Y el fútbol no se contamina: LaLiga sigue siendo LaLiga.
assert clasificar("Marca", "El Real Madrid gana en LaLiga",
                  "https://www.marca.com/futbol/primera-division/x.html",
                  "laliga") == "laliga"

# --- Top-100 con cupo: el fútbol reciente no expulsa al baloncesto ---
def noticia(i, deporte, competicion):
    return {"titulo": f"n{i}", "enlace": f"https://example.com/{i}",
            "fecha": f"2026-12-19T{23 - i // 60:02d}:{59 - i % 60:02d}:00+00:00",
            "deporte": deporte, "competicion": competicion}

# 150 de fútbol más recientes que todo el baloncesto (caso real).
noticias = [noticia(i, "futbol", "laliga") for i in range(150)]
noticias += [noticia(200 + i, "baloncesto", "baloncesto") for i in range(10)]
noticias += [noticia(300 + i, "baloncesto", "nba") for i in range(10)]
salida = seleccionar(noticias)
assert len(salida) == 100, len(salida)
basket = [n for n in salida if n["competicion"] == "baloncesto"]
nba = [n for n in salida if n["competicion"] == "nba"]
assert len(basket) == 6, len(basket)
assert len(nba) == 6, len(nba)
# Las reservadas son las más recientes de cada sección.
assert [n["titulo"] for n in basket] == [f"n{200 + i}" for i in range(6)]
assert [n["titulo"] for n in nba] == [f"n{300 + i}" for i in range(6)]
# El resto es el fútbol más reciente y el orden cronológico se conserva.
futbol = [n for n in salida if n["deporte"] == "futbol"]
assert len(futbol) == 88
assert futbol[0]["titulo"] == "n0" and futbol[-1]["titulo"] == "n87"
posiciones = [noticias.index(n) for n in salida]
assert posiciones == sorted(posiciones)

# Sin baloncesto disponible no se inventa nada ni se pierde hueco.
salida = seleccionar([noticia(i, "futbol", "general") for i in range(150)])
assert len(salida) == 100
# Con menos de 100 en total, entra todo.
salida = seleccionar(noticias[:50])
assert len(salida) == 50
# Deporte «nba» heredado de datos viejos también cuenta como NBA.
viejas = [noticia(i, "futbol", "general") for i in range(120)]
viejas += [noticia(400 + i, "nba", "general") for i in range(3)]
salida = seleccionar(viejas)
assert sum(1 for n in salida if n["deporte"] == "nba") == 3

# --- Portada: filtra por competición además de deporte ---
index = (root / "index.html").read_text(encoding="utf-8")
portada = (root / "portada.js").read_text(encoding="utf-8")
assert 'const esNBA=n=>(n.deporte||"").toLowerCase()==="nba"' \
       '||(n.competicion||"").toLowerCase()==="nba"' in portada
# «Más baloncesto» se rellena con el resto de las tres ligas
# tras pintar sus apartados (excluyéndolas quedaba oculta).
assert "esBaloncesto(n)||esNBA(n)||esACB(n)||esEuroliga(n)" in portada
assert "all.filter(esNBA)" in portada
# El filtro imposible anterior no debe volver.
assert 'filter(n=>(n.deporte||"").toLowerCase()==="nba")' not in portada

print("test_basket_portada: OK")
