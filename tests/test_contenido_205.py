"""Contenido/datos tras PR #204 (2026-12-19 23:52 CET).

Medido en vivo: 87/100 resúmenes propios, 95/100 imágenes, sin
incidencias; baloncesto NBA 6/6, ACB 11/11 y Euroliga 7/7 en
resumen y foto. Pero «Así está la clasificación de LaLiga...» (La
Vanguardia vía Google, sin foto ni resumen posible) ocupaba hueco
de LaLiga, dos directos de Segunda ya acabados (Ceuta-Eibar y Real
Sociedad B-Córdoba) seguían en el top-100 horas después, y el panel
Fabrizio se había quedado en el post de las 11:23 con 5 posts
nuevos publicados (último 14:04). El workflow que publica
datos_marcadores.json queda como paso manual (sin permiso de
workflows en la integración): ver resumen de la tanda.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_205
"""
import json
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


class ClasificacionServicioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_asi_esta_la_clasificacion_es_pagina_de_datos(self):
        titulo = ("Así está la clasificación de LaLiga EA Sports tras "
                  "los resultados de los partidos de la jornada 17")
        self.assertTrue(self.r["titulo_es_pagina_datos"](
            titulo, "https://news.google.com/rss/articles/x"))
        self.assertEqual(self.r["motivo_no_resumible"](
            "https://example.com/noticia", titulo), "pagina_de_datos")
        # Crónica que menciona la clasificación no cae.
        self.assertFalse(self.r["titulo_es_pagina_datos"](
            "El Barça duerme líder y abre brecha en la clasificación",
            "https://as.com/futbol/primera/x-f202612-n/"))

    def test_espejo_en_generador(self):
        codigo = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        self.assertIn('"así está la clasificación"', codigo)


class DirectoCaducadoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, enlace, fecha, **extra):
        base = {"titulo": titulo, "medio": "Medio", "enlace": enlace,
                "fecha": fecha, "competicion": "laliga2",
                "deporte": "futbol"}
        base.update(extra)
        return base

    def test_directo_viejo_no_desplaza_resumibles(self):
        viejo = self._n(
            "Ceuta - Eibar, en directo | LaLiga Hypermotion",
            "https://www.mundodeportivo.com/futbol/ceuta-eibar-directo.html",
            "2026-12-19T17:24:46+00:00",
            imagen="https://img.example/d.jpg")
        relleno = [self._n(
            f"Crónica de LaLiga número {i}",
            f"https://as.com/futbol/primera/n{i}-f202612-n/",
            "2026-12-19T22:30:00+00:00",
            competicion="laliga",
            imagen="https://img.example/x.jpg",
            resumen_propio="Resumen propio.") for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](
            relleno + [viejo], limite=10)
        self.assertNotIn(viejo["titulo"], [n["titulo"] for n in sel])
        self.assertEqual(len(sel), 10)

    def test_directo_reciente_se_queda(self):
        reciente = self._n(
            "Barça - Real Sociedad, en directo",
            "https://www.mundodeportivo.com/futbol/barca-directo.html",
            "2026-12-19T22:10:00+00:00",
            competicion="laliga",
            imagen="https://img.example/d.jpg")
        relleno = [self._n(
            f"Crónica de LaLiga número {i}",
            f"https://as.com/futbol/primera/n{i}-f202612-n/",
            "2026-12-19T22:30:00+00:00",
            competicion="laliga",
            imagen="https://img.example/x.jpg",
            resumen_propio="Resumen propio.") for i in range(9)]
        sel = self.r["seleccionar_top_noticias"](
            relleno + [reciente], limite=10)
        self.assertIn(reciente["titulo"], [n["titulo"] for n in sel])


class FabrizioTests(unittest.TestCase):
    def test_fabrizio_al_dia_y_ordenado(self):
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        noticias = datos["noticias"]
        fechas = [n["fecha"] for n in noticias]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        self.assertEqual(
            noticias[0]["enlace"],
            # Post del récord del Barça (2026-12-19 15:24),
            # recogido en la tanda tras #228.
            "https://www.instagram.com/p/DhJgFYeAHXg/")
        self.assertGreaterEqual(datos["ultima_actualizacion"],
                                noticias[0]["fecha"])
        enlaces = [n["enlace"] for n in noticias]
        self.assertEqual(len(enlaces), len(set(enlaces)))


if __name__ == "__main__":
    unittest.main()
