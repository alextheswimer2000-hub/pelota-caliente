"""Contenido/datos tras PR #201 (2026-12-19 23:21 CET).

Medido en vivo: 85/100 resúmenes propios, 92/100 imágenes, sin
incidencias activas; baloncesto NBA/ACB/Euroliga 23/23 en ambas.
Pero el panel Champions salía 0/3 y 0/3 con tres páginas que no
son noticias («Resultados en vivo, partidos y tablas» de
365Scores, «Estadísticas de goles... ambos anotan» y la «Tabla de
Posiciones Ligue 1» de dongqiudi ocupando el cupo Ligue 1), y el
cupo reservaba tarjetas indirectas sin foto ni resumen posible.
En marcadores, el directo SportAPI daba los 4 de LaLiga FT
correctos (Sevilla 4-0 Racing, Valencia 0-2 Espanyol, Osasuna
1-3 Villarreal, Barça 3-0 Real Sociedad) aunque el respaldo
Football-Data aún los traía TIMED (retraso del plan gratuito; la
clasificación sí incluía la jornada).

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_202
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


class PaginasDatosTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_paginas_de_datos_no_son_noticias(self):
        es = self.r["titulo_es_pagina_datos"]
        self.assertTrue(es(
            "UEFA Champions League: Resultados en vivo, partidos y tablas",
            "https://news.google.com/rss/articles/x"))
        self.assertTrue(es(
            "Estadísticas de goles de Inter de Milán 2025/26: más de "
            "2.5, ambos anotan y arco en cero",
            "https://news.google.com/rss/articles/y"))
        self.assertTrue(es(
            "Tabla de Posiciones Ligue 1 2026/27 – Clasificación y "
            "Puntos Hoy | All Football",
            "https://m.dongqiudi.com/es/standings/12"))
        # Crónicas normales que mencionan la tabla no caen.
        self.assertFalse(es(
            "El Barça duerme líder y abre brecha en la clasificación",
            "https://as.com/futbol/primera/x-f202612-n/"))
        self.assertFalse(es(
            "Las estadísticas de goles de Haaland asustan a Europa",
            "https://as.com/futbol/internacional/y-f202612-n/"))

    def test_motivo_pagina_de_datos_espejo(self):
        motivo = self.r["motivo_no_resumible"]
        self.assertEqual(motivo(
            "https://m.dongqiudi.com/es/standings/12",
            "Tabla de Posiciones Ligue 1"), "pagina_de_datos")
        self.assertEqual(motivo(
            "https://example.com/noticia",
            "Champions: resultados en vivo, partidos y tablas"),
            "pagina_de_datos")
        codigo = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        self.assertIn('"/standings/"', codigo)
        self.assertIn('"tabla de posiciones"', codigo)
        self.assertIn('"partidos y tablas"', codigo)


class CupoSinBasuraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, enlace, competicion="champions",
           fecha="2026-12-19T20:00:00+00:00", **extra):
        base = {"titulo": titulo, "medio": "Medio", "enlace": enlace,
                "fecha": fecha, "competicion": competicion,
                "deporte": "futbol"}
        base.update(extra)
        return base

    def test_panel_no_reserva_indirectas_sin_foto(self):
        basura = [
            self._n("UEFA Champions League: Resultados en vivo, "
                    "partidos y tablas",
                    "https://news.google.com/rss/articles/a",
                    fecha="2026-12-19T02:22:00+00:00"),
            self._n("Las Águilas Negras ponen la mira en los puestos "
                    "de Champions League",
                    "https://news.google.com/rss/articles/b",
                    medio="beIN SPORTS",
                    fecha="2026-12-17T13:20:00+00:00"),
        ]
        relleno = [self._n(f"Crónica de LaLiga número {i}",
                           f"https://as.com/futbol/primera/n{i}-f202612-n/",
                           competicion="laliga",
                           imagen="https://img.example/x.jpg",
                           resumen_propio="Resumen propio.")
                   for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](
            relleno + basura, limite=10)
        titulos = [n["titulo"] for n in sel]
        self.assertNotIn(basura[0]["titulo"], titulos)
        self.assertNotIn(basura[1]["titulo"], titulos)
        self.assertEqual(len(sel), 10)

    def test_panel_reserva_resumible_con_foto(self):
        buena = self._n("La Champions vuelve en enero con el "
                        "Barça ya clasificado",
                        "https://as.com/futbol/champions/x-f202612-n/",
                        fecha="2026-12-18T10:00:00+00:00",
                        imagen="https://img.example/y.jpg")
        relleno = [self._n(f"Crónica de LaLiga número {i}",
                           f"https://as.com/futbol/primera/n{i}-f202612-n/",
                           competicion="laliga",
                           imagen="https://img.example/x.jpg",
                           resumen_propio="Resumen propio.")
                   for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](
            relleno + [buena], limite=10)
        self.assertIn(buena["titulo"], [n["titulo"] for n in sel])


if __name__ == "__main__":
    unittest.main()
