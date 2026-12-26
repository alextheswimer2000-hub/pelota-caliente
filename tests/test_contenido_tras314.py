"""Contenido/datos tras PR #314 (2026-12-26).

Medido en vivo al empezar (noticias.json 11:22 UTC): 100
noticias, 69 con resumen propio y 92 con imagen; 76 partidos
SIN_RESULTADO en marcadores, sin inventar. Defectos reales del
top-100: 2 fichas plantilla de equipo de Footboom («Greystones
United: partidos, resultados y plantilla» y «Lincoln Utd. W:
...», /football/team/, sin foto, cupo Europa League), agenda
de Olé («Partidos de HOY, sábado 26 de diciembre: horario y
por dónde ver fútbol en vivo», /agenda-deportiva/) y guía de
TV de La Vanguardia («TORNEO INTERNACIONAL LALIGA FUTURES hoy
en TV: horarios y canales», /deportes-hoy/).

Corrección sin inventar: esas rutas/fórmulas de servicio
fuera en la ingesta y espejo en motivo_no_resumible de ambos
scripts. Una noticia sobre derechos de TV o sobre la
plantilla de un equipo no cae.

Sin red ni secretos. Uso:
python3 -m unittest tests.test_contenido_tras314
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


class ServicioTras314Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    CASOS = [
        ("Greystones United: partidos, resultados y plantilla",
         "https://www.footboom1.com/es/football/team/greystones-united"),
        ("Lincoln Utd. W: partidos, resultados y plantilla",
         "https://www.footboom1.com/es/football/team/lincoln-utd-w"),
        ("Partidos de HOY, sábado 26 de diciembre: horario y "
         "por dónde ver fútbol en vivo",
         "https://www.ole.com.ar/agenda-deportiva/partidos-hoy.html"),
        ("TORNEO INTERNACIONAL LALIGA FUTURES (Fútbol) hoy en "
         "TV: horarios y canales",
         "https://www.lavanguardia.com/deportes-hoy/futbol/"
         "torneo-internacional-laliga-futures/"),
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

    def test_noticia_propia_no_cae(self):
        for titulo, enlace in [
            ("Derechos TV de Ligue 1: clubes piden revisar el acuerdo",
             "https://ejemplo.es/derechos-tv-ligue-1"),
            ("La plantilla del Celta vuelve al trabajo tras Navidad",
             "https://ejemplo.es/plantilla-celta"),
            ("El Barça gana al Madrid en el Clásico de LaLiga",
             "https://ejemplo.es/clasico"),
        ]:
            with self.subTest(titulo=titulo):
                self.assertFalse(
                    self.r["titulo_es_pagina_datos"](titulo, enlace))
                self.assertEqual(
                    self.r["motivo_no_resumible"](enlace, titulo), "")
                self.assertEqual(
                    gen.motivo_no_resumible(
                        {"titulo": titulo, "enlace": enlace}), "")


if __name__ == "__main__":
    unittest.main()
