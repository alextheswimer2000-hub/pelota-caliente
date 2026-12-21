"""Regresión de navegación móvil en Fantasy y estadísticas de jugadores."""
import pathlib
import re
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


class MobileNavigationTests(unittest.TestCase):
    def test_fantasy_no_usa_carrusel_horizontal(self):
        # CSS inline de Fantasy partido a fantasy.css (v103).
        html = (RAIZ / "fantasy.html").read_text(encoding="utf-8") + (RAIZ / "fantasy.css").read_text(encoding="utf-8")
        self.assertIn("grid-template-columns:repeat(3,minmax(0,1fr))!important;overflow:visible!important", html)
        self.assertIn("grid-template-columns:repeat(2,minmax(0,1fr))!important", html)
        self.assertIn("overflow-wrap:anywhere", html)

    def test_selector_estadisticas_muestra_todas_las_pestanas(self):
        css = (RAIZ / "estadisticas-jugadores.css").read_text(encoding="utf-8")
        self.assertIn(".tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))", css)
        self.assertIn("overflow:visible;max-width:100%", css)
        self.assertIn("@media(max-width:360px){.tabs{grid-template-columns:repeat(2,minmax(0,1fr))", css)

    def test_cache_pwa_renovada(self):
        sw = (RAIZ / "sw.js").read_text(encoding="utf-8")
        match = re.search(r'const CACHE_NAME = "pelota-caliente-v(\d+)"', sw)
        self.assertIsNotNone(match)
        self.assertGreaterEqual(int(match.group(1)), 96)


if __name__ == "__main__":
    unittest.main()
