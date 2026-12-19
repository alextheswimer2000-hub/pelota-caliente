"""Contenido tras PR #175 (2026-12-19).

Medido en el top-100 de las 21:08 UTC (67/100 resúmenes propios,
84/100 imágenes): se coló la página de partido de ESPN.com
«Liverpool 2-1 Spurs (Dec 19, 2026) Game Analysis» porque el
filtro de inglés se aplicaba antes de resolver el enlace de
Google News y el titular solo sumaba un acierto («game»).

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_176
"""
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
    sys.modules.setdefault("urllib3.util", types.ModuleType("urllib3.util"))
    fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
    corte = fuente.index("# Conservamos el último estado")
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


def cargar_generador():
    sys.modules.setdefault("requests", types.ModuleType("requests"))
    fuente = (RAIZ / "generar_resumenes_ia.py").read_text(encoding="utf-8")
    espacio = {}
    exec(fuente[:fuente.index("def main():")], espacio)
    return espacio


class EspnGameAnalysisTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_game_analysis_se_descarta_sin_resolver(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "Liverpool 2-1 Spurs (Dec 19, 2026) Game Analysis",
            "https://news.google.com/rss/articles/CBMi"))

    def test_game_analysis_se_descarta_resuelto(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "Liverpool 2-1 Spurs (Dec 19, 2026) Game Analysis",
            "https://www.espn.com/soccer/report/_/gameId/401879200"))

    def test_espanol_no_se_descarta(self):
        for titulo, enlace in (
                ("Coudet, nuevo entrenador del Elche",
                 "https://as.com/futbol/primera/x-n/"),
                ("El Unicaja se mete en la pelea por la Copa con "
                 "récord de triples",
                 "https://www.marca.com/baloncesto/acb/x.html"),
                ("Víctor Muñoz revoluciona Anfield",
                 "https://www.sport.es/es/noticias/premier-league/x")):
            self.assertFalse(
                self.r["titular_probablemente_ingles"](titulo, enlace),
                titulo)

    def test_refiltro_tras_resolver_existe(self):
        fuente = (RAIZ / "actualizar_noticias.py").read_text(
            encoding="utf-8")
        self.assertIn(
            "titular_probablemente_ingles(titulo, enlace_original)",
            fuente)


class TopeSinFotoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_sport_con_resumen_sin_foto_cuenta_para_el_tope(self):
        noticias = []
        for i in range(8):
            noticias.append({
                "titulo": f"SPORT {i}", "medio": "SPORT",
                "enlace": f"https://www.sport.es/es/noticias/x-{i}",
                "fecha": "2026-12-19T21:00:00+00:00",
                "competicion": "laliga", "deporte": "futbol",
                "resumen_propio": "Resumen propio."})
        for i in range(8):
            noticias.append({
                "titulo": f"AS {i}", "medio": "AS",
                "enlace": f"https://as.com/futbol/x-{i}-n/",
                "fecha": "2026-12-19T20:00:00+00:00",
                "competicion": "laliga", "deporte": "futbol",
                "imagen": "foto.jpg", "resumen_propio": "Resumen."})
        seleccionadas = self.r["seleccionar_top_noticias"](
            noticias, limite=10)
        sport = [n for n in seleccionadas if n["medio"] == "SPORT"]
        self.assertEqual(len(seleccionadas), 10)
        self.assertLessEqual(len(sport), 5)


class ImagenEstructuradaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.g = cargar_generador()

    def test_foto_json_ld(self):
        scripts = ['{"@type":"NewsArticle","image":'
                   '{"url":"https://example.com/foto.jpg"}}']
        self.assertEqual(
            self.g["_imagen_estructurada"](scripts),
            "https://example.com/foto.jpg")

    def test_foto_json_ld_lista(self):
        scripts = ['{"image":["https://example.com/a.jpg"]}']
        self.assertEqual(
            self.g["_imagen_estructurada"](scripts),
            "https://example.com/a.jpg")

    def test_sin_foto_devuelve_vacio(self):
        self.assertEqual(
            self.g["_imagen_estructurada"](['{"headline":"x"}']), "")


if __name__ == "__main__":
    unittest.main()
