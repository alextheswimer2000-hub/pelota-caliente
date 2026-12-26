"""Contenido/datos tras PR #298 (2026-12-21).

Medido en vivo al empezar (noticias.json 20:18 UTC): 100
noticias, 73 con resumen propio (80,2 % sobre resumibles) y 93
con imagen; baloncesto NBA 13/11 resumen, ACB 10/9, Euroliga
4/4. Defectos reales del top-100: 6 piezas del mismo anuncio
de horarios de octavos de Copa (18:37-19:18 UTC, MD x4 + AS +
SPORT), plantillas/servicio como noticia sin resumen (ESPN
Deportes /cronica/_/juegoId y /jugadas/_/juegoId, Eurosport
live-lineup «Convocatoria & Alineación», guía de TV de DAZN
en cupo Champions y promo «Sigue en directo el programa
Colgados del Aro» en cupo ACB) y titular en inglés de Yahoo
(«Fàbregas gives verdict on Como performance against Milan»).
Fabrizio: último post 20/12 14:54, caducidad 48 h ya en
cliente; marcadores 76 SIN_RESULTADO por cuota BDFutbol, sin
inventar.

Correcciones sin inventar: anuncio de horarios colapsa
específica contra general de la ronda (dos específicas de
equipos distintos sin general se quedan); plantillas/servicio
fuera en la ingesta y espejo en motivo_no_resumible de ambos
scripts; vocabulario inglés gives/verdict/performance.

Sin red ni secretos. Uso:
python3 -m unittest tests.test_contenido_tras298
"""
import os
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

os.environ.setdefault("FOOTBALL_DATA_TOKEN", "dummy-test")

import generar_resumenes_ia as gen  # noqa: E402
from test_contenido_240 import cargar_recolector  # noqa: E402


def noticia(titulo, competicion="laliga"):
    return {"titulo": titulo, "competicion": competicion,
            "fecha": "2026-12-21T19:00:00+00:00",
            "imagen": "https://ejemplo.es/foto.jpg",
            "enlace": "https://ejemplo.es/noticia"}


class AnuncioHorariosTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_seis_piezas_mismo_anuncio_quedan_una(self):
        piezas = [
            noticia("Regalo de Reyes para la Real con el horario "
                    "de los octavos de Copa del Rey"),
            noticia("Ya se conocen todos los horarios de los "
                    "octavos de final de la Copa del Rey Mapfre",
                    "general"),
            noticia("Ya hay horario para el Sporting-Barça de Copa"),
            noticia("Ya hay horario del Athletic-Deportivo de Copa"),
            noticia("Fechas y horarios de los octavos de final "
                    "de la Copa del Rey", "general"),
            noticia("Ya se conocen los horarios de los octavos de "
                    "final de la Copa del Rey 2026/27 tras el lío"),
            noticia("El Barça gana al Madrid en el Clásico de LaLiga"),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](piezas)
        self.assertEqual(descartadas, 5)
        self.assertEqual(len(salida), 2)

    def test_dos_especificas_sin_general_se_quedan(self):
        piezas = [
            noticia("Ya hay horario para el Sporting-Barça de Copa"),
            noticia("Ya hay horario del Athletic-Deportivo de Copa"),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](piezas)
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(salida), 2)


class PlantillasServicioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    CASOS = [
        ("Resumen del partido Warriors 116-101 Bucks "
         "(20 de Dic., 2026)",
         "https://espndeportes.espn.com/basquetbol/nba/"
         "cronica/_/juegoId/401910157"),
        ("Relato Suns 105-96 Grizzlies (20 de Dic., 2026)",
         "https://espndeportes.espn.com/basquetbol/nba/"
         "jugadas/_/juegoId/401910151"),
        ("NK Celje - NEC Convocatoria & Alineación: "
         "Europa League Fútbol",
         "https://www.eurosport.es/futbol/europa-league/"
         "nk-celje-nec_mtc21878890/live-lineup"),
        ("Programación DAZN España: Guía de TV y qué ver hoy",
         "https://www.dazn.com/es-ES/news/producciones-dazn/"
         "programacion-dazn-espana-guia-tv-que-ver"),
        ("Sigue en directo el programa 'Colgados del Aro "
         "by Endesa'",
         "https://www.marca.com/baloncesto/acb/2026/12/21/"
         "sigue-directo-programa-colgados-aro.html"),
    ]

    def test_fuera_en_ingesta_y_espejo(self):
        for titulo, enlace in self.CASOS:
            with self.subTest(titulo=titulo):
                self.assertTrue(
                    self.r["titulo_es_pagina_datos"](titulo, enlace))
                self.assertEqual(
                    self.r["motivo_no_resumible"](enlace, titulo),
                    "pagina_de_datos")
                self.assertEqual(
                    gen.motivo_no_resumible(
                        {"titulo": titulo, "enlace": enlace}),
                    "pagina_de_datos")

    def test_cronica_propia_no_cae(self):
        titulo = "El Madrid gana una gran batalla en Zaragoza"
        enlace = "https://www.marca.com/baloncesto/acb/2026/12/21/x.html"
        self.assertFalse(
            self.r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertEqual(
            self.r["motivo_no_resumible"](enlace, titulo), "")


class TitularInglesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_yahoo_gives_verdict_fuera(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "Fàbregas gives verdict on Como performance "
            "against Milan",
            "https://sports.yahoo.com/fabregas-gives-verdict"))
        self.assertFalse(self.r["titular_probablemente_ingles"](
            "Fàbregas valora el empate del Como ante el Milan",
            "https://www.mundodeportivo.com/futbol/serie-a/x.html"))


if __name__ == "__main__":
    unittest.main()
