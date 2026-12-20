"""Contenido/datos tras PR #230 (2026-12-20 01:26 CET).

Primer ciclo del bot tras la #230 (noticias.json 2026-12-20
00:24 UTC): imágenes 92 -> 94/100 (5 fotos nuevas), basura de
servicio fuera (portada MD, clasificación Eurosport y stats de
Apollon ya no están), ACB 10/10, Euroliga 6/6 y Ligue 1 3/3 en
resumen y foto. Pero los resúmenes bajaron 90 -> 89/100 porque
entraron piezas sin resumen posible: vídeo en alemán de
OneFootball en el panel Champions («Wir öffnen 1000 Champions
League Packs...»), 3 shorts seguidos de Jijantes en LaLiga y
fichas de datos de dongqiudi con foto y resumen de tabla
(/season/ en Champions y /round/ en Bundesliga, que quedó
1/3 en foto y 2/3 en resumen).

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_233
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


class BasuraFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_video_en_aleman_fuera(self):
        r = self.r
        self.assertTrue(r["titular_probablemente_ingles"](
            "Wir öffnen 1000 Champions League Packs - Bis ich "
            "alle goldenen Karten habe!",
            "https://onefootball.com/es/video/wir-oeffnen-1000"))
        # Titulares en español con nombres alemanes no caen.
        self.assertFalse(r["titular_probablemente_ingles"](
            "El Bayern gana al Dortmund con un gol de Musiala "
            "en el último minuto",
            "https://as.com/futbol/internacional/bayern-n/"))

    def test_fichas_temporada_y_jornada_fuera(self):
        r = self.r
        casos = [
            ("Resultados y calendario de la Champions League "
             "2026/27: todos los partidos por jornada",
             "https://m.dongqiudi.com/es/season/27456"),
            ("2. Bundesliga de Alemania 2025/26 jornada 19: "
             "resultados",
             "https://m.dongqiudi.com/es/round/24783-19"),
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
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El Dortmund gana y se acerca al Bayern en la "
            "Bundesliga",
            "https://www.beinsports.com/es-es/futbol/bundesliga/x"))


class TopeIndirectosTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_shorts_sin_resumen_no_copan_el_relleno(self):
        def noticia(titulo, enlace, fecha, **extra):
            n = {"titulo": titulo, "medio": "Medio",
                 "enlace": enlace, "fecha": fecha,
                 "competicion": "laliga", "deporte": "futbol",
                 "imagen": "https://img.example/x.jpg"}
            n.update(extra)
            return n
        pool = [
            noticia("Short uno del post partido",
                    "https://www.youtube.com/shorts/aaa",
                    "2026-12-19T23:50:00+00:00"),
            noticia("Short dos del post partido",
                    "https://www.youtube.com/shorts/bbb",
                    "2026-12-19T23:45:00+00:00"),
            noticia("Short tres del post partido",
                    "https://www.youtube.com/shorts/ccc",
                    "2026-12-19T23:40:00+00:00"),
            noticia("Crónica resumible del partido",
                    "https://as.com/futbol/primera/cronica-n/",
                    "2026-12-19T23:30:00+00:00",
                    resumen_propio="Resumen propio de la crónica."),
            noticia("Otra crónica resumible",
                    "https://www.marca.com/futbol/otra.html",
                    "2026-12-19T23:20:00+00:00",
                    resumen_propio="Resumen propio de la crónica."),
        ]
        sel = self.r["seleccionar_top_noticias"](pool, limite=4)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 4)
        self.assertNotIn("Short tres del post partido", titulos)
        self.assertIn("Crónica resumible del partido", titulos)
        self.assertIn("Otra crónica resumible", titulos)


if __name__ == "__main__":
    unittest.main()
