"""Contenido/datos tras PR #212 (2026-12-20 00:01 CET).

Medido en vivo: 86/100 resúmenes propios, 95/100 imágenes, sin
incidencias; NBA 6/6, ACB 14/15 y Euroliga 7/7 en resumen y foto.
Pero el Barça-Real Sociedad entraba tres veces en el top-100
(crónica «Barcelona 3-0 Real Sociedad: resumen, goles y
resultado», vídeo «Resumen y goles del FC Barcelona vs. Real
Sociedad» y galería «Barça - Real Sociedad, en imágenes», las
tres sin resumen), «Dro encuentra una puerta abierta en París»
(SPORT, feed de fútbol) salía como deporte «deportes» y ocupaba
hueco de «Más deportes», y ese panel solo tenía 4 tarjetas
(tenis x2, fútbol americano y Dro) porque hockey y boxeo ni
siquiera estaban en el filtro de portada.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_213
"""
import pathlib
import re
import sys
import types
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


def cargar_recolector():
    for nombre in ("requests", "feedparser"):
        sys.modules.setdefault(nombre, types.ModuleType(nombre))
    sys.modules["requests"].Session = object
    for nombre, clase in (("requests.adapters", "HTTPAdapter"),
                          ("urllib3.util.retry", "Retry")):
        modulo = types.ModuleType(nombre)
        setattr(modulo, clase, object)
        sys.modules.setdefault(nombre, modulo)
    sys.modules.setdefault("urllib3", types.ModuleType("urllib3"))
    sys.modules.setdefault("urllib3.util",
                           types.ModuleType("urllib3.util"))
    fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
    corte = fuente.index("# Conservamos el último estado")
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


def noticia(titulo, enlace, fecha, **extra):
    n = {"titulo": titulo, "medio": "AS", "enlace": enlace,
         "fecha": fecha, "competicion": "laliga", "deporte": "futbol"}
    n.update(extra)
    return n


class DedupMismoPartidoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_marcador_pegado_da_tokens(self):
        self.assertEqual(
            self.r["tokens_partido"](
                "Barcelona 3-0 Real Sociedad: resumen, goles y resultado"),
            frozenset({"barcelona", "real", "sociedad"}))
        # Baloncesto con marcador pegado, mismo patrón.
        self.assertEqual(
            self.r["tokens_partido"]("Lleida 95-91 Breogán: resumen"),
            frozenset({"lleida", "breogan"}))

    def test_marcador_inicial_no_es_enfrentamiento(self):
        self.assertEqual(
            self.r["tokens_partido"](
                "3-0: Exhibición con diez para cerrar el año"),
            frozenset())

    def test_cronica_video_y_galeria_un_solo_hueco(self):
        noticias = [
            noticia("Barcelona 3-0 Real Sociedad: resumen, goles y "
                    "resultado",
                    "https://as.com/futbol/primera/barcelona-real-"
                    "sociedad-en-directo-f202612-d/",
                    "2026-12-19T22:50:01+00:00",
                    imagen="https://img.as.com/a.jpg"),
            noticia("Resumen y goles del FC Barcelona vs. Real "
                    "Sociedad, jornada 17 de LaLiga EA Sports",
                    "https://as.com/futbol/videos/resumen-y-goles-del-"
                    "fc-barcelona-vs-real-sociedad/",
                    "2026-12-19T22:48:47+00:00",
                    imagen="https://img.as.com/b.jpg"),
            noticia("Barça - Real Sociedad, en imágenes",
                    "https://www.mundodeportivo.com/futbol/fc-barcelona/"
                    "20261219/barca-real-sociedad-en-imagenes.html",
                    "2026-12-19T22:04:14+00:00", medio="Mundo Deportivo",
                    imagen="https://img.md.com/c.jpg"),
            # El 1x1 de cada equipo es pieza distinta: no cae.
            noticia("El 1x1 del Barça ante la Real Sociedad",
                    "https://www.mundodeportivo.com/futbol/fc-barcelona/"
                    "20261219/1x1-barca.html",
                    "2026-12-19T21:40:00+00:00", medio="Mundo Deportivo",
                    imagen="https://img.md.com/d.jpg",
                    resumen_propio="Resumen propio del 1x1."),
        ]
        resultado, descartadas = self.r["deduplicar_directos"](noticias)
        self.assertEqual(descartadas, 2)
        titulos = [n["titulo"] for n in resultado]
        self.assertIn("Barcelona 3-0 Real Sociedad: resumen, goles y "
                      "resultado", titulos)
        self.assertIn("El 1x1 del Barça ante la Real Sociedad", titulos)


class GeneralEsFutbolTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_feed_general_sin_club_es_futbol(self):
        self.assertEqual(
            self.r["clasificar_deporte"](
                "SPORT", "Dro encuentra una puerta abierta en París",
                "https://news.google.com/rss/articles/x", "general"),
            "futbol")

    def test_deporte_ajeno_sigue_saliendo_antes(self):
        # Tenis de Olé (categoría argentina) y hockey de ESPN
        # Deportes (categoría deportes) no se contaminan.
        self.assertEqual(
            self.r["clasificar_deporte"](
                "Olé", "Gran triunfo de Ugo Carabelli ante Tirante",
                "https://www.ole.com.ar/tenis/x.html", "argentina"),
            "tenis")
        self.assertEqual(
            self.r["clasificar_deporte"](
                "ESPN Deportes", "Flames vs. Panthers en vivo",
                "https://espndeportes.espn.com/nhl/juego/_/juegoId/1",
                "deportes"),
            "hockey")


class MasDeportesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, i, deporte, competicion="deportes",
           fecha="2026-12-19T18:00:00+00:00", **extra):
        n = {"titulo": f"{deporte}{i}", "medio": "Olé",
             "enlace": f"https://www.ole.com.ar/{deporte}/{i}",
             "fecha": fecha, "competicion": competicion,
             "deporte": deporte, "imagen": "https://img.ole.com/x.jpg",
             "resumen_propio": "Resumen propio de la pieza."}
        n.update(extra)
        return n

    def test_cupo_mas_deportes_no_queda_medio_vacio(self):
        # 120 de LaLiga recientes expulsaban a tenis/hockey/boxeo.
        ns = [self._n(i, "futbol", "laliga") for i in range(120)]
        ns += [self._n(200, "tenis", "tenis"),
               self._n(201, "hockey"),
               self._n(202, "boxeo"),
               self._n(203, "formula1", "formula1")]
        sel = self.r["seleccionar_top_noticias"](ns, limite=100)
        self.assertEqual(len(sel), 100)
        otros = [n for n in sel if n["deporte"] != "futbol"]
        self.assertEqual(len(otros), 3)

    def test_cupo_no_resucita_viejas_ni_sin_calidad(self):
        ns = [self._n(i, "futbol", "laliga") for i in range(120)]
        ns += [self._n(200, "tenis", "tenis",
                       fecha="2026-11-01T18:00:00+00:00")]
        # Indirecto sin foto ni resumen: calidad negativa, no reserva.
        ns += [self._n(201, "hockey",
                       enlace="https://news.google.com/rss/articles/x",
                       imagen=None, resumen_propio=None)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=100)
        self.assertEqual(
            [n for n in sel if n["deporte"] != "futbol"], [])

    def test_portada_incluye_hockey_y_boxeo(self):
        # Portada partida en HTML+CSS+JS (PR #254).
        index = ((RAIZ / "index.html").read_text(encoding="utf-8")
                       + (RAIZ / "portada.css").read_text(encoding="utf-8")
                       + (RAIZ / "portada.js").read_text(encoding="utf-8"))
        self.assertIn('"hockey","boxeo"', index)
        sw = (RAIZ / "sw.js").read_text(encoding="utf-8")
        version = int(re.search(r'pelota-caliente-v(\d+)', sw).group(1))
        self.assertGreaterEqual(version, 69)


if __name__ == "__main__":
    unittest.main()
