"""Contenido/datos tras PR #234 (2026-12-20 01:54 CET).

Medición en vivo (noticias.json 2026-12-20 00:31 UTC, main
#234): resúmenes propios 92/100, imágenes 95/100, baloncesto
completo (NBA 7 con 6 resúmenes + directo Mavericks-Bulls,
ACB 11/11, Euroliga 6/6, todo con foto), sin titulares en
inglés ni duplicados exactos, Fabrizio Romano al día (último
post propio 2026-12-19 15:24 CET, ya resumido con enlace en
datos_fichajes.json). Pero 5 piezas de dongqiudi (All
Football) de hace 3-6 días rellenaban los cupos Bundesliga,
Ligue 1, Champions y Europa League («Bayern cae ante el
Hoffenheim» del 14 sin resumen, «Resultados de Sheriff
2018/19» SEO) y el 1x1 de SPORT «al descanso» seguía en el
top-100 con el partido acabado, sin foto ni resumen.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_235
"""
import pathlib
import sys
import types
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

import generar_resumenes_ia as gen  # noqa: E402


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


class DongqiudiFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_dongqiudi_fuera_entero(self):
        r = self.r
        casos = [
            ("Bayern Múnich cae ante el Hoffenheim y crece la "
             "preocupación por su visita al Manchester United",
             "https://m.dongqiudi.com/es/news/418292"),
            ("Resultados de Sheriff 2018/19: todos los partidos "
             "y marcadores | All Football",
             "https://m.dongqiudi.com/es/news/418100"),
            ("Bochum vence 4-2 a Heidenheim en la 2. Bundesliga",
             "https://www.dongqiudi.com/es/news/418200"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(
                r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                             "pagina_de_datos", titulo)
            self.assertEqual(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}),
                "pagina_de_datos", titulo)
        # La misma crónica en un medio original no cae.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El Bayern cae ante el Hoffenheim en la Bundesliga",
            "https://as.com/futbol/internacional/bayern-n/"))

    def test_1x1_al_descanso_fuera(self):
        r = self.r
        titulo = ("El 1x1 del Barça contra la Real Sociedad "
                  "al descanso")
        enlace = ("https://www.sport.es/es/noticias/barca/"
                  "1x1-barca-real-sociedad-descanso-137676105")
        self.assertTrue(r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                         "pagina_de_datos")
        self.assertEqual(
            gen.motivo_no_resumible(
                {"enlace": enlace, "titulo": titulo}),
            "pagina_de_datos")
        # El 1x1 final sí es noticia.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El 1x1 del Barça contra la Real Sociedad",
            "https://www.sport.es/es/noticias/barca/1x1-final"))


class FrescuraPanelesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_panel_no_reserva_piezas_de_hace_6_dias(self):
        def noticia(titulo, enlace, fecha, competicion="bundesliga"):
            return {"titulo": titulo, "medio": "Medio",
                    "enlace": enlace, "fecha": fecha,
                    "competicion": competicion, "deporte": "futbol",
                    "imagen": "https://img.example/x.jpg",
                    "resumen_propio": "Resumen propio."}
        pool = [
            noticia("Crónica de hoy de LaLiga",
                    "https://as.com/futbol/hoy-n/",
                    "2026-12-20T00:10:00+00:00", "laliga"),
            noticia("Bundesliga de hace seis días",
                    "https://as.com/futbol/vieja-n/",
                    "2026-12-14T03:42:00+00:00"),
            noticia("Bundesliga de hace dos días",
                    "https://as.com/futbol/fresca-n/",
                    "2026-12-18T10:00:00+00:00"),
        ]
        # limite=2: entra la de hoy y la reserva de panel debe
        # ser la de hace dos días, no la de hace seis (antes el
        # corte de 7 días la reservaba por calidad/orden).
        sel = self.r["seleccionar_top_noticias"](pool, limite=2)
        titulos = [n["titulo"] for n in sel]
        self.assertIn("Bundesliga de hace dos días", titulos)
        self.assertNotIn("Bundesliga de hace seis días", titulos)


if __name__ == "__main__":
    unittest.main()
