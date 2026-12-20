"""Contenido/datos tras PR #239 (2026-12-20 02:10 CET).

Medido en vivo (noticias.json 01:03 UTC): 100 noticias,
91 con resumen propio y 96 con imagen; baloncesto NBA 7
(6 resúmenes), ACB 15 (14), Euroliga 6/6, todo con foto.
Fabrizio Romano sin posts nuevos desde las 15:24 CET del
19 (ya en datos_fichajes.json). Problemas reales:

- Los resúmenes IA del 1x1 inventaban hechos: «el portero
  Cubarsí... expulsado» y Ter Stegen/Olmo/Gordon en el
  Barça-Real Sociedad. El 1x1/uno por uno final sigue como
  noticia, pero deja de resumirse y se purga el guardado.
- Promo «La Superpica de Biwenger» (AS), «Encuesta Olé:»
  y 3 crónicas de Primera Catalana/Lliga Elit (MD) en el
  top-100 desplazando noticias nacionales.
- Clasificación por sección: AS /futbol/segunda/ salía
  LaLiga (Burgos-Girona) o general (Eibar, Obolskii) y
  /futbol/primera/ caía en general (Joan García, Sarabia,
  Nervión...): 8 de las 14 «general» mal etiquetadas.
- Crónicas ACB duplicadas con el mismo marcador: Lleida-
  Breogán 95-91 x2 y Unicaja-Joventut 115-98 x2.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_240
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

    def test_promo_encuesta_y_regional_fuera(self):
        r = self.r
        casos = [
            ("La Superpica de Biwenger: elige el mejor jugador "
             "de cada partido de la jornada 17 en LaLiga",
             "https://as.com/futbol/primera/la-superpica-de-"
             "biwenger-f202612-n/"),
            ("Encuesta Olé: tras las consagraciones de Boca y "
             "River, ¿qué pack de títulos es más valioso?",
             "https://www.ole.com.ar/futbol-primera/river-boca"
             "_0_XE8ZeyWRBn.html"),
            ("Crónica de los 8 compromisos de la jornada 13 "
             "del grupo 3 de Primera Catalana",
             "https://www.mundodeportivo.com/futbol/"
             "futbol-catala/20261220/1004265151/cronica.html"),
            ("3 partidos efectúan el pistoletazo de salida a "
             "la jornada 13 de la Lliga Elit",
             "https://www.mundodeportivo.com/futbol/"
             "futbol-catala/20261220/1004265143/lliga-elit.html"),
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
        # Una encuesta como hecho noticioso sí entra.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "La encuesta revela que la afición quiere a Flick",
            "https://www.mundodeportivo.com/futbol/fc-barcelona"
            "/20261220/encuesta-flick.html"))

    def test_1x1_final_es_noticia_pero_no_se_resume(self):
        r = self.r
        casos = [
            ("El 1x1 del Barça ante la Real Sociedad",
             "https://www.mundodeportivo.com/futbol/"
             "fc-barcelona/20261219/1004265060/1x1-barca.html"),
            ("El uno por uno de River campeón ante Belgrano",
             "https://www.ole.com.ar/river-plate/river-belgrano"
             "_0_eSg5VCEHxA.html"),
        ]
        for titulo, enlace in casos:
            # No cae en la ingesta (decisión de la #235)...
            self.assertFalse(
                r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            # ...pero no consume cuota IA ni reutiliza resumen.
            self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                             "pagina_de_datos", titulo)
            self.assertEqual(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}),
                "pagina_de_datos", titulo)


class ClasificacionSeccionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_seccion_primera_y_segunda_de_as(self):
        clasificar = self.r["clasificar"]
        self.assertEqual(clasificar(
            "AS", "El Burgos remonta el Girona y sueña a lo grande",
            "https://as.com/futbol/segunda/el-burgos-remonta-el-"
            "girona-f202612-n/", "general"), "laliga2")
        self.assertEqual(clasificar(
            "AS", "El Eibar pone orden en el vendaval del Murube",
            "https://as.com/futbol/segunda/el-eibar-pone-orden-"
            "f202612-n/", "general"), "laliga2")
        self.assertEqual(clasificar(
            "AS", "Joan García, KO por una fractura nasal",
            "https://as.com/futbol/primera/joan-garcia-ko-"
            "f202612-n/", "general"), "laliga")
        self.assertEqual(clasificar(
            "AS", "Nervión sueña en grande",
            "https://as.com/futbol/primera/nervion-suena-"
            "f202612-n/", "general"), "laliga")
        # Olé /futbol-primera/ es la Primera argentina, no LaLiga.
        self.assertEqual(clasificar(
            "Olé", "Confirmado el nuevo entrenador de Independiente",
            "https://www.ole.com.ar/futbol-primera/x.html",
            "argentina"), "argentina")
        # Primera RFEF no hereda la sección de Primera.
        self.assertEqual(clasificar(
            "AS", "Una manita para despedir el año en Primera RFEF",
            "https://as.com/futbol/primera-rfef/una-manita-"
            "f202612-n/", "general"), "rfef")


class DedupMarcadorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, fecha, comp="acb"):
        return {"titulo": titulo, "medio": "Medio",
                "enlace": "https://example.com/" + titulo[:12],
                "fecha": fecha, "competicion": comp,
                "deporte": "baloncesto",
                "imagen": "https://img.example/x.jpg",
                "resumen_propio": "Resumen propio."}

    def test_cronica_acb_mismo_marcador_no_se_duplica(self):
        pool = [
            self._n("Baño de ilusión ilerdense a costa del Río "
                    "Breogán (95-91)", "2026-12-19T22:33:00+00:00"),
            self._n("95-91: El Lleida da un golpe sobre la mesa "
                    "ante el Breogán", "2026-12-19T22:04:00+00:00"),
            self._n("115-98: El festival de triples de Unicaja "
                    "deja KO a la Penya", "2026-12-19T20:44:00+00:00"),
            self._n("Unicaja se luce ante Asisa Joventut haciendo "
                    "historia desde el 6,75 (115-98)",
                    "2026-12-19T20:44:00+00:00"),
            # Ángulo distinto del mismo partido: se queda.
            self._n("El Lleida gana 95-91 pero pierde a su base "
                    "por lesión", "2026-12-19T22:40:00+00:00"),
        ]
        resultado, descartadas = \
            self.r["deduplicar_casi_identicas"](pool)
        titulos = [n["titulo"] for n in resultado]
        self.assertEqual(descartadas, 2, titulos)
        self.assertEqual(len(resultado), 3, titulos)
        self.assertIn("El Lleida gana 95-91 pero pierde a su base "
                      "por lesión", titulos)


if __name__ == "__main__":
    unittest.main()
