"""Contenido tras #344 (2026-12-27): cobertura viva 81/100
resumenes propios y 93/100 imagenes, pero Mundo Deportivo
39/100 pese al tope de 25: solo 77/100 piezas frescas de 24 h
(Navidad, LaLiga parada) y el forzado final rellena con el
medio dominante. Se suma Relevo con RSS directo verificado
(15 piezas con foto) para diversificar el pool fresco en
espanol sin enlaces indirectos de Google News.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


class ContenidoTras344(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_relevo_fuente_directa_en_espanol(self):
        fuentes = self.r["FUENTES"]
        relevo = [f for f in fuentes if f["medio"] == "Relevo"]
        self.assertEqual(len(relevo), 1)
        self.assertEqual(relevo[0]["url"],
                         "https://www.relevo.com/rss")
        self.assertNotIn("news.google.com", relevo[0]["url"])
        self.assertNotEqual(relevo[0].get("idioma"), "en")


if __name__ == "__main__":
    unittest.main()
