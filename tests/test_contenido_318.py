"""Contenido tras #317 (2026-12-26): clasificaciones reales del top-100.

Boxing Day salía boxeo, FC Futures salía ACB/LaLiga, la Serie A
brasileña ocupaba el panel italiano, el superordenador de LaLiga
caía en Europa League y un titular BBC de F1 en inglés entraba
porque «Las Vegas» contaba como marcador español.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402

clasificar = clasificar_deporte = titular_probablemente_ingles = None


class Contenido318(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # No cargar al importar: cargar_recolector sustituye
        # requests.Session por un stub y rompería en CI los módulos
        # que se importan después en el discover.
        global clasificar, clasificar_deporte, titular_probablemente_ingles
        r = cargar_recolector()
        clasificar = r["clasificar"]
        clasificar_deporte = r["clasificar_deporte"]
        titular_probablemente_ingles = r["titular_probablemente_ingles"]

    def test_boxing_day_es_futbol_no_boxeo(self):
        titulo = "Buendía, titular en el Aston Villa por el primer partido del Boxing Day de la Premier League"
        enlace = "https://www.ole.com.ar/futbol-internacional/inglaterra/buendia.html"
        self.assertEqual(clasificar_deporte("Olé", titulo, enlace, "deportes"), "futbol")
        self.assertEqual(clasificar("Olé", titulo, enlace, "deportes"), "premier")

    def test_futbol_base_no_es_acb_ni_laliga(self):
        titulo = "El Barça pone rumbo a Gran Canaria para volver a soñar con LaLiga FC Futures"
        enlace = "https://www.sport.es/es/noticias/barca/futbol-base/barca-gran-canaria.html"
        self.assertEqual(clasificar("SPORT", titulo, enlace, "acb"), "general")
        titulo2 = "Horarios del Infantil B en el XXX Torneo Internacional LaLiga FC Futures"
        self.assertEqual(clasificar("Google News", titulo2, "https://news.google.com/rss/x", "laliga"), "general")

    def test_serie_a_brasilena_no_es_italiana(self):
        titulo = "Americano vs Flamengo"
        enlace = "https://www.tudn.com/futbol/brasileno-serie-a/americano-vs-flamengo"
        self.assertEqual(clasificar("TUDN", titulo, enlace, "seriea"), "internacional")

    def test_superordenador_laliga_no_es_europa_league(self):
        titulo = "El superordenador de LaLiga resuelve todo: campeón, Champions, Europa League y Conference"
        enlace = "https://www.estadiodeportivo.com/futbol/primera-division/superordenador.html"
        self.assertEqual(clasificar("Estadio Deportivo", titulo, enlace, "europa-league"), "laliga")

    def test_femenino_one_club_woman_y_rolfo(self):
        self.assertEqual(
            clasificar("MD", "El One Club Woman 2026 del Athletic ya está en manos de Mo Marley",
                       "https://www.mundodeportivo.com/futbol/athletic-bilbao/x.html", "laliga"),
            "femenino")
        self.assertEqual(
            clasificar("MD", "Rolfö confiesa que sufrió dos abortos en su etapa en el Barça",
                       "https://www.mundodeportivo.com/futbol/fc-barcelona/x.html", "laliga"),
            "femenino")

    def test_bbc_f1_en_ingles_fuera(self):
        self.assertTrue(titular_probablemente_ingles(
            "From caravans to Las Vegas - Palmowski's road to F1 Academy glory",
            "https://www.bbc.co.uk/sport/formula1/articles/x"))


if __name__ == "__main__":
    unittest.main()
