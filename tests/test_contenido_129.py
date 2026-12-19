"""Contenido/datos 2026-12-19 (tras PR #128): dedup de directos del
mismo partido y clasificación de deportes que se colaban.
actualizar_noticias.py es un script (se ejecuta al importarlo), así que
se extraen solo las funciones a probar con ast.
Uso: python3 tests/test_contenido_129.py
"""
import ast
import re
import unicodedata
from datetime import datetime
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / "actualizar_noticias.py").read_text(encoding="utf-8")
tree = ast.parse(src)
want = {"motivo_no_resumible", "tokens_partido", "deduplicar_directos",
        "clasificar_deporte"}
partes = []
for nodo in tree.body:
    if isinstance(nodo, ast.Assign) and \
            getattr(nodo.targets[0], "id", "") == "_TOKENS_RUIDO_PARTIDO":
        partes.append(ast.get_source_segment(src, nodo))
    if isinstance(nodo, ast.FunctionDef) and nodo.name in want:
        partes.append(ast.get_source_segment(src, nodo))
ns = {"re": re, "unicodedata": unicodedata, "datetime": datetime}
exec("\n\n".join(partes), ns)
deduplicar = ns["deduplicar_directos"]
clasificar_deporte = ns["clasificar_deporte"]

def noticia(titulo, enlace, fecha, resumen=None, imagen=None):
    n = {"titulo": titulo, "enlace": enlace, "fecha": fecha}
    if resumen:
        n["resumen_propio"] = resumen
    if imagen:
        n["imagen"] = imagen
    return n

# Mismo partido en tres medios: queda uno (el más reciente con foto).
noticias = [
    noticia("Liverpool - Tottenham en directo: Premier League hoy, en vivo",
            "https://as.com/x", "2026-12-19T18:40:00+00:00", imagen="a.jpg"),
    noticia("Liverpool v Tottenham: Premier League – live",
            "https://theguardian.com/x", "2026-12-19T18:34:00+00:00"),
    noticia("LIVE BLOG: Liverpool vs Tottenham Hotspur | Premier League",
            "https://bein.com/x", "2026-12-19T17:22:00+00:00"),
    # Partido distinto con un equipo común: no es duplicado.
    noticia("Barcelona - Real Sociedad, en directo",
            "https://md.com/a", "2026-12-19T18:12:00+00:00"),
    noticia("Real Sociedad B - Córdoba, en directo: LaLiga Hypermotion",
            "https://as.com/b", "2026-12-19T18:40:00+00:00"),
    # Noticia normal (resumible) con guion: nunca se deduplica.
    noticia("Barça - Patri: principio de acuerdo para la renovación",
            "https://sport.es/x", "2026-12-19T16:58:00+00:00"),
]
noticias.sort(key=lambda n: n["fecha"], reverse=True)
salida, descartadas = deduplicar(noticias)
assert descartadas == 2, descartadas
titulos = [n["titulo"] for n in salida]
assert sum("Liverpool" in t for t in titulos) == 1, titulos
assert any("Barcelona - Real Sociedad" in t for t in titulos)
assert any("Real Sociedad B" in t for t in titulos)
assert any("Patri" in t for t in titulos)
assert all("_tokens_partido" not in n for n in salida)

# Si un duplicado tiene resumen propio, manda ese aunque sea más viejo.
noticias = [
    noticia("Barcelona - Real Sociedad, en directo",
            "https://md.com/a", "2026-12-19T18:12:00+00:00", imagen="a.jpg"),
    noticia("Barcelona - Real Sociedad, en directo: LaLiga EA Sports",
            "https://as.com/a", "2026-12-19T18:39:00+00:00",
            resumen="Resumen propio de prueba con longitud suficiente."),
]
salida, descartadas = deduplicar(noticias)
assert descartadas == 1 and salida[0]["enlace"] == "https://as.com/a", salida

# Mismo enfrentamiento con más de 12 h de diferencia: no se toca
# (puede ser la vuelta u otro día de competición).
noticias = [
    noticia("Milan - Como, en directo: Serie A",
            "https://as.com/a", "2026-12-19T16:47:00+00:00"),
    noticia("AC Milan - Como, en directo | Serie A",
            "https://md.com/a", "2026-12-20T16:00:00+00:00"),
]
salida, descartadas = deduplicar(noticias)
assert descartadas == 0 and len(salida) == 2, salida

# Deportes que se colaban como fútbol/deportes genéricos.
assert clasificar_deporte(
    "ESPN Deportes", "49ers esperan que lesiones no sean graves",
    "https://espndeportes.espn.com/futbol-americano/nota/_/id/1",
    "deportes") == "futbol-americano"
assert clasificar_deporte(
    "BBC Sport · Deportes", "Root leads England",
    "https://www.bbc.com/sport/cricket/articles/x", "deportes") == "cricket"
assert clasificar_deporte(
    "BBC Sport · Deportes", "Wade Out wins Ascot Long Walk",
    "https://www.bbc.com/sport/horse-racing/articles/x",
    "deportes") == "hipica"
# Racing (club) no es hípica.
assert clasificar_deporte(
    "Mundo Deportivo", "Racing sigue sin técnico",
    "https://www.mundodeportivo.com/futbol/x", "general") == "futbol"

print("test_contenido_129: OK")
