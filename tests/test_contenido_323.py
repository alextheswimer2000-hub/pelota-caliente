"""Contenido tras #322 (2026-12-26): top-100 real de las 14:26 UTC.

78/100 resúmenes propios y 90/100 imágenes. SPORT metía 5
tarjetas sin foto ni resumen pese a su tope de 3: la pasada
forzada de apartadas frescas las trataba como «resumibles» y
las reintroducía antes de mirar el resto de 24-48 h. Colados
además: horarios de cantera del Real Madrid oficial, ficha
«Flamengo vs Fluminense» de TUDN vía Google y vídeo-quiz
«Bundesliga Quiz HARD!» de OneFootball en el cupo Bundesliga.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
import generar_resumenes_ia as gen  # noqa: E402
from test_contenido_240 import cargar_recolector  # noqa: E402


class Contenido323(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_tope_sport_no_se_rompe_en_pasada_forzada(self):
        noticias = []
        for i in range(6):
            noticias.append({
                "titulo": f"Pieza SPORT fresca número {i} del Barça",
                "medio": "SPORT", "competicion": "laliga",
                "deporte": "futbol",
                "enlace": f"https://www.sport.es/es/noticias/barca/pieza-{i}",
                "fecha": f"2026-12-26T13:5{i}:00+00:00",
            })
        for i in range(10):
            noticias.append({
                "titulo": f"Crónica resumible número {i} de LaLiga",
                "medio": "MARCA", "competicion": "laliga",
                "deporte": "futbol",
                "enlace": f"https://www.marca.com/futbol/cronica-{i}.html",
                "fecha": f"2026-12-25T08:4{i}:00+00:00",
                "imagen": "https://example.com/foto.jpg",
                "resumen_propio": "Resumen propio ya generado.",
            })
        sel = self.r["seleccionar_top_noticias"](noticias, limite=10)
        sport = [n for n in sel if n["medio"] == "SPORT"]
        self.assertEqual(len(sel), 10)
        self.assertLessEqual(len(sport), 3)

    def test_servicio_y_ficha_fuera(self):
        r = self.r
        casos = [
            ("Horarios del Infantil B en el XXX Torneo "
             "Internacional LaLiga FC Futures",
             "https://www.realmadrid.com/es-ES/noticias/futbol/"
             "cantera-masculina/actualidad/horarios-del-infantil-b"),
            ("Flamengo vs Fluminense",
             "https://news.google.com/rss/articles/CBMi"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(r["titulo_es_pagina_datos"](titulo, enlace),
                            titulo)
            # La ficha vía Google cae antes como enlace_indirecto;
            # en ambos casos no se resume y la ingesta la descarta.
            self.assertIn(r["motivo_no_resumible"](enlace, titulo),
                          ("pagina_de_datos", "enlace_indirecto"), titulo)
            self.assertIn(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}),
                ("pagina_de_datos", "enlace_indirecto"), titulo)
        # Crónica con titular propio sobre el mismo partido sí entra.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "Flamengo vs Fluminense: el derbi se decide en el 90",
            "https://www.marca.com/futbol/flamengo-fluminense.html"))

    def test_video_quiz_fuera(self):
        r = self.r
        self.assertTrue(r["titulo_es_pagina_datos"](
            "Bundesliga Quiz HARD!",
            "https://onefootball.com/es/video/bundesliga-quiz-hard-44024183"))
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El quiz de LaLiga que pone a prueba a los aficionados",
            "https://www.marca.com/futbol/quiz-laliga-aficionados.html"))


if __name__ == "__main__":
    unittest.main()
