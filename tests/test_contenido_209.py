"""Contenido/datos tras PR #208 (2026-12-19 23:52 CET).

Medido en vivo: 88/100 resúmenes propios, 95/100 imágenes, sin
incidencias; NBA 6/6, ACB 13/13 y Euroliga 7/7 en resumen y foto;
Fabrizio al día (sin posts tras el de las 14:04; el de las 08:40
es el mismo récord de Haaland que el de las 08:59). Pero en el
top-100 había: la página-sección «Euroleague» de Eurohoops
(/page/1437/) con el resumen de otra pieza, la página de servicio
«Jornada 17... horarios, resultados...» con resumen caducado, el
índice genérico «Noticias Barcelona - Real Sociedad: La Liga -
Fútbol» sin foto ni resumen, dos parejas casi idénticas (récord
de triples del Unicaja x2 y Coudet al Elche x2) y un resumen de
previa («recibe hoy...») bajo el titular «Barcelona 3-0 Real
Sociedad: resumen, goles y resultado», reutilizado por URL.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_209
"""
import json
import pathlib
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


class PaginasSeccionServicioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_euroleague_seccion_fuera(self):
        titulo, enlace = ("Euroleague",
                          "https://www.eurohoops.net/es/euroleague-es/page/1437/")
        self.assertTrue(self.r["titulo_es_generico"](titulo))
        self.assertTrue(self.r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertEqual(self.r["motivo_no_resumible"](enlace, titulo),
                         "pagina_de_datos")

    def test_jornada_horarios_resultados_fuera(self):
        titulo = ("Jornada 17 de la Liga: horarios, resultados de "
                  "los partidos y resumen")
        enlace = "https://elpais.com/deportes/futbol/2026-12-18/x.html"
        self.assertTrue(self.r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertEqual(self.r["motivo_no_resumible"](enlace, titulo),
                         "pagina_de_datos")

    def test_indice_generico_fuera(self):
        titulo = "Noticias Barcelona - Real Sociedad: La Liga - Fútbol"
        enlace = "https://news.google.com/rss/articles/x"
        self.assertTrue(self.r["titulo_es_pagina_datos"](titulo, enlace))

    def test_cronicas_no_caen(self):
        for titulo, enlace in (
                ("El Unicaja iguala el récord de triples de la Liga Endesa",
                 "https://www.acb.com/articulo/x"),
                ("Noticias del Barça: Fermín estará en el derbi",
                 "https://as.com/futbol/primera/x-f202612-n/"),
                ("El Barça duerme líder y abre brecha en la clasificación",
                 "https://as.com/futbol/primera/y-f202612-n/"),
                ("Horarios de la jornada 18: el derbi, el sábado",
                 "https://as.com/futbol/primera/z-f202612-n/")):
            self.assertFalse(
                self.r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertFalse(self.r["titulo_es_generico"](titulo), titulo)

    def test_live_blog_ingles_fuera(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "LIVE BLOG: Liverpool vs Tottenham Hotspur | Premier League",
            "https://news.google.com/rss/articles/x"))
        self.assertFalse(self.r["titular_probablemente_ingles"](
            "Liverpool 2-1 Tottenham: Gakpo decide en Anfield",
            "https://as.com/futbol/internacional/x-f202612-n/"))

    def test_espejo_en_generador(self):
        codigo = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        for aguja in ('"page", "pagina"', '"horarios, resultados"',
                      '_t.startswith("noticias ")',
                      "resumen_es_previa_caducada", '"previa_caducada"'):
            self.assertIn(aguja, codigo)


class CasiIdenticasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, fecha, **extra):
        base = {"titulo": titulo, "medio": "Medio",
                "enlace": "https://example.com/" + titulo[:12],
                "fecha": fecha, "competicion": "acb",
                "deporte": "baloncesto"}
        base.update(extra)
        return base

    def test_unicaja_y_coudet_se_quedan_en_una(self):
        noticias = [
            self._n("El Unicaja iguala el récord histórico de triples "
                    "en la Liga Endesa", "2026-12-19T22:11:00+00:00",
                    resumen_propio="Resumen.", imagen="https://i/x.jpg"),
            self._n("El Unicaja iguala el récord de triples de la "
                    "Liga Endesa", "2026-12-19T20:33:00+00:00",
                    resumen_propio="Resumen.", imagen="https://i/y.jpg"),
            self._n("Chacho Coudet, nuevo entrenador del Elche",
                    "2026-12-19T21:02:00+00:00",
                    resumen_propio="Resumen.", imagen="https://i/z.jpg"),
            self._n("Coudet, nuevo entrenador del Elche",
                    "2026-12-19T20:36:00+00:00",
                    resumen_propio="Resumen.", imagen="https://i/w.jpg"),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual(descartadas, 2)
        self.assertEqual(len(salida), 2)

    def test_1x1_de_cada_equipo_no_cae(self):
        noticias = [
            self._n("El 1x1 del Barça ante la Real Sociedad",
                    "2026-12-19T22:25:00+00:00"),
            self._n("El 1x1 de la Real Sociedad ante el Barça",
                    "2026-12-19T22:06:00+00:00"),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual((len(salida), descartadas), (2, 0))

    def test_angulos_distintos_no_caen(self):
        noticias = [
            self._n("Joan García, KO por una fractura nasal",
                    "2026-12-19T21:43:00+00:00"),
            self._n("Joan Garcia apunta a fractura nasal: cambio y "
                    "entra Livakovic", "2026-12-19T21:38:00+00:00"),
            self._n("El Unicaja se mete en la pelea por la Copa con "
                    "récord de triples", "2026-12-19T20:59:00+00:00"),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual((len(salida), descartadas), (3, 0))


class PreviaCaducadaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_previa_bajo_resultado_cae(self):
        self.assertTrue(self.r["resumen_es_previa_caducada"](
            "Barcelona 3-0 Real Sociedad: resumen, goles y resultado",
            "El Barcelona de Hansi Flick recibe hoy a la Real "
            "Sociedad en el Camp Nou con la intención de igualar "
            "su mejor racha de victorias consecutivas."))

    def test_cronica_y_previa_legitima_no_caen(self):
        self.assertFalse(self.r["resumen_es_previa_caducada"](
            "Barcelona 3-0 Real Sociedad: resumen, goles y resultado",
            "El Barcelona goleó 3-0 a la Real Sociedad con un "
            "doblete de Raphinha y un golazo de Cancelo."))
        self.assertFalse(self.r["resumen_es_previa_caducada"](
            "El Barça recibe a la Real Sociedad en el Camp Nou",
            "El Barcelona recibe hoy a la Real Sociedad con la "
            "intención de igualar su mejor racha."))


class FabrizioTests(unittest.TestCase):
    def test_fabrizio_al_dia_sin_sello_futuro(self):
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        noticias = datos["noticias"]
        fechas = [n["fecha"] for n in noticias]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        self.assertEqual(
            noticias[0]["enlace"],
            # Post del récord del Barça (2026-12-19 15:24),
            # recogido en la tanda tras #228.
            "https://www.instagram.com/p/DhJgFYeAHXg/")
        self.assertGreaterEqual(datos["ultima_actualizacion"],
                                noticias[0]["fecha"])
        enlaces = [n["enlace"] for n in noticias]
        self.assertEqual(len(enlaces), len(set(enlaces)))


if __name__ == "__main__":
    unittest.main()
