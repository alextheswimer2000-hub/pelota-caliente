"""Contenido/datos: streaming en inglés fuera (2026-12-20).

Prioridades de Alejandro: móvil todo y datos precisos sin
inventar. Tras la #240 el ciclo de las 01:25 UTC dejó el
top-100 en 86 resúmenes y 93 imágenes, con «Watch Chelsea -
Aston Villa Live Stream Online | DAZN ES» (dazn.com/en-ES/
home/...) en Premier sin foto ni resumen: una página de
streaming en inglés no es una noticia y en móvil es una
tarjeta vacía. El vídeo de beIN (/articles-video/) tampoco
es resumible.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_243
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

import generar_resumenes_ia as gen  # noqa: E402
from test_contenido_240 import cargar_recolector  # noqa: E402


class StreamingFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_watch_live_stream_dazn_fuera(self):
        r = self.r
        titulo = "Watch Chelsea - Aston Villa Live Stream Online | DAZN ES"
        enlace = ("https://www.dazn.com/en-ES/home/"
                  "102cvxyzd9arlzdeu1rex0pio0/64n1y8fbt0alu5by2gdcs8b59")
        self.assertTrue(r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertTrue(r["titular_probablemente_ingles"](titulo, enlace))
        self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                         "pagina_de_datos")
        self.assertEqual(
            gen.motivo_no_resumible({"enlace": enlace, "titulo": titulo}),
            "pagina_de_datos")
        # Crónica DAZN en español sí entra.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El Chelsea remonta al Aston Villa en Stamford Bridge",
            "https://www.dazn.com/es-ES/news/futbol/chelsea-aston-villa/x"))

    def test_video_bein_no_resumible(self):
        r = self.r
        titulo = ("Ferran Torres marca en cada debut con el PSG: "
                  "Ligue 1, Champions y Copa Intercontinental")
        enlace = ("https://www.beinsports.com/es-us/football/"
                  "coupe-de-france/articles-video/ferran-torres-2026-12-20")
        self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                         "video_o_galeria")
        self.assertEqual(
            gen.motivo_no_resumible({"enlace": enlace, "titulo": titulo}),
            "video_o_galeria")


if __name__ == "__main__":
    unittest.main()
