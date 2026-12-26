"""Contenido tras #319 (2026-12-26): top-100 real de las 14:02 UTC.

75/100 resúmenes propios y 89/100 imágenes. Colados: ficha de
partido futuro Footboom, líderes plantilla ACB, titular inglés
de Fabrizio en YouTube, Boxing Day como boxeo por slug cortado
y 4 directos Premier sin foto ni resumen seguidos.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


class Contenido320(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_plantillas_footboom_y_acb_fuera(self):
        r = self.r
        casos = [
            ("CE Europa vs Real Madrid B en vivo: alineaciones y stats (23/05)",
             "https://www.footboom1.com/es/football/game/ce-europa-real-madrid-b-2027-05-23"),
            ("Líderes históricos en puntos - Surne Bilbao",
             "https://www.acb.com/es/liga/equipos/surne-bilbao-4/lideres/detalle?categoria=points"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                             "pagina_de_datos", titulo)

    def test_fabrizio_ingles_fuera(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "🚨💣 LUKAKU SURPRISE! BALDE BLITZ! TRENT: BIG DECISION! "
            "MAN UTD REJECT: DIFFERENT IDEA! JJ: 7 FIGURE!",
            "https://www.youtube.com/watch?v=QEAN5Dy-5PU"))

    def test_boxing_day_slug_cortado_es_futbol(self):
        self.assertEqual(self.r["clasificar_deporte"](
            "Mundo Deportivo",
            "Este es el gol más rocambolesco del año y llega en el Boxing Day",
            "https://www.mundodeportivo.com/futbol/premier-league/20261226/1004266957/gol-comico-apertura-boxing.html",
            "deportes"), "futbol")

    def test_tope_directos_sin_foto_ni_resumen(self):
        # 4 directos sin calidad + 8 resumibles: solo 2 directos
        # en el corte de 10; las resumibles desplazan al resto.
        noticias = []
        for i in range(4):
            noticias.append({
                "titulo": f"Equipo {i} - Rival {i}, en directo | Premier League",
                "medio": "Mundo Deportivo", "competicion": "premier",
                "deporte": "futbol",
                "enlace": f"https://www.mundodeportivo.com/futbol/premier-league/directo-{i}.html",
                "fecha": f"2026-12-26T13:5{i}:00+00:00",
            })
        for i in range(8):
            noticias.append({
                "titulo": f"Crónica resumible número {i} de LaLiga",
                "medio": "MARCA", "competicion": "laliga",
                "deporte": "futbol",
                "enlace": f"https://www.marca.com/futbol/cronica-{i}.html",
                "fecha": f"2026-12-26T13:4{i}:00+00:00",
                "imagen": "https://example.com/foto.jpg",
            })
        sel = self.r["seleccionar_top_noticias"](noticias, limite=10)
        directos = [n for n in sel if "en directo" in n["titulo"]]
        self.assertEqual(len(sel), 10)
        self.assertLessEqual(len(directos), 2)


if __name__ == "__main__":
    unittest.main()
