"""Contenido/datos tras PR #238 (2026-12-20 02:02 CET).

Primer ciclo del bot tras la #238 (noticias.json 2026-12-20
00:58 UTC): dongqiudi 5 -> 0 y la pieza más vieja pasa del
14 al 17 de diciembre, baloncesto completo (NBA 7, ACB 14
con 13 resúmenes, Euroliga 6/6). Pero resúmenes 92 -> 89/100
e imágenes 95 -> 93/100 porque el hueco de los paneles lo
llenaron 3 piezas de fcbayern.com sin foto (2 sin resumen,
host con 403) en Bundesliga y la página de servicio de
365Scores «UEFA Europa League: Resultados en Vivo y
Calendario» en Europa League, también sin foto ni resumen.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_239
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


class PaginasServicioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_statistics_y_365scores_fuera(self):
        r = self.r
        casos = [
            ("Estadísticas: FC Bayern vs. Bremen - Bundesliga 26/27",
             "https://fcbayern.com/es/matches/profis/bundesliga/"
             "2026-2027/fc-bayern-muenchen-sv-werder-bremen-"
             "19-12-2026/statistics"),
            ("UEFA Europa League: Resultados en Vivo y Calendario "
             "de Fútbol",
             "https://www.365scores.com/es/football/league/"
             "europa-league-11"),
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
        # Crónica del Bayern en su web sí es noticia.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "Reacciones al partido contra el Bremen",
            "https://fcbayern.com/es/noticias/2026/12/reacciones-x"))


class CupoHostBloqueadoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_bayern_sin_foto_no_reserva_cupo(self):
        def noticia(titulo, enlace, fecha, **extra):
            n = {"titulo": titulo, "medio": "Medio",
                 "enlace": enlace, "fecha": fecha,
                 "competicion": "bundesliga", "deporte": "futbol"}
            n.update(extra)
            return n
        pool = [
            noticia("Reacciones del Bayern sin foto",
                    "https://fcbayern.com/es/noticias/2026/12/a",
                    "2026-12-19T22:41:00+00:00"),
            noticia("Análisis del Bayern sin foto",
                    "https://fcbayern.com/es/noticias/2026/12/b",
                    "2026-12-19T22:02:00+00:00"),
            noticia("El Leipzig gana con foto y resumen",
                    "https://as.com/futbol/internacional/leipzig-n/",
                    "2026-12-19T20:00:00+00:00",
                    imagen="https://img.example/x.jpg",
                    resumen_propio="Resumen propio."),
            noticia("El Dortmund gana con foto",
                    "https://www.beinsports.com/es-es/futbol/x",
                    "2026-12-19T19:00:00+00:00",
                    imagen="https://img.example/y.jpg",
                    resumen_propio="Resumen propio."),
        ]
        sel = self.r["seleccionar_top_noticias"](pool, limite=2)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 2)
        self.assertNotIn("Reacciones del Bayern sin foto", titulos)
        self.assertNotIn("Análisis del Bayern sin foto", titulos)


if __name__ == "__main__":
    unittest.main()
