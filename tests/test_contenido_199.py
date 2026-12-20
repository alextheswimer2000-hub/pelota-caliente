"""Contenido/datos tras PR #198 (2026-12-19 23:15 CET).

Medido en vivo: 84/100 resúmenes propios y 93/100 imágenes, con los
8 resumibles en espera tras fallar (2 eran galerías: fotorrelato de AS
y «Las imágenes del…» de MD, que gastaban cuota saliendo sin_texto) y
una incidencia permanente de ESPN·NBA (fuente en inglés sin marcar).
En marcadores, BDFutbol duplicaba LaLiga entera el domingo a las
12:00 (35 partidos fantasma el 2026-12-20: Barça-Real Sociedad ya
jugado el 19, Athletic-Betis antes de jugarse el 21) y Segunda/RFEF
programados salían todos a las 12:00 como si fuera la hora real
(81/81 Primera RFEF y 135/135 Segunda RFEF a las 11:00 UTC). El
calendario además descartaba el PD del domingo y se quedaba con la
hora de jornada de BDFutbol.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_199
"""
import json
import os
import pathlib
import sys
import types
import unittest
from datetime import datetime, timezone

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
os.environ.setdefault("FOOTBALL_DATA_TOKEN", "dummy-test")


def cargar_recolector():
    for nombre in ("requests", "feedparser"):
        sys.modules.setdefault(nombre, types.ModuleType(nombre))
    class _Session:
        def __init__(self):
            self.headers = {}
    sys.modules["requests"].Session = _Session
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


class GaleriasNoResumiblesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_fotorrelato_y_las_imagenes_son_galeria(self):
        motivo = self.r["motivo_no_resumible"]
        self.assertEqual(motivo(
            "https://as.com/futbol/fotorrelato/la-brutal-patada-f202612-f/",
            "La brutal patada de Gerard Martín"), "video_o_galeria")
        self.assertEqual(motivo(
            "https://www.mundodeportivo.com/futbol/laliga/20261219/"
            "1004265046/imagenes-osasuna-villarreal.html",
            "Las imágenes del Osasuna - Villarreal en el duelo del Sadar"),
            "video_o_galeria")
        # Un artículo normal que menciona imágenes no se descarta.
        self.assertEqual(motivo(
            "https://as.com/futbol/primera/una-noticia-f202612-n/",
            "Las imágenes confirman el fuera de juego, según el CTA"), "")

    def test_espejo_en_generador(self):
        codigo = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        self.assertIn('"/fotorrelato"', codigo)
        self.assertIn('"las imágenes del"', codigo)

    def test_espn_nba_marcada_en_ingles(self):
        fuente = [f for f in self.r["FUENTES"]
                  if f["medio"] == "ESPN · NBA"]
        self.assertEqual(len(fuente), 1)
        self.assertEqual(fuente[0].get("idioma"), "en")


class VentanaMarcadoresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import sincronizar_futbol
        cls.sf = sincronizar_futbol
        cls.ahora = datetime(2026, 12, 19, 21, 37, tzinfo=timezone.utc)

    def _pd(self, **extra):
        base = {"id": 1, "competicion": "Primera Division",
                "codigo_competicion": "PD",
                "fecha": "2026-12-19T20:00:00Z", "estado": "TIMED",
                "local": "FC Barcelona", "visitante": "Real Sociedad",
                "escudo_local": "b.png", "escudo_visitante": "r.png",
                "goles_local": None, "goles_visitante": None,
                "jornada": 17, "estadio": "", "fuente": "Football-Data.org"}
        base.update(extra)
        return base

    def _bdf(self, **extra):
        base = {"id": "bdf-1", "competicion": "Spanish First Division",
                "codigo_competicion": "BDF_spain-1",
                "fecha": "2026-12-20T11:00:00+00:00",
                "estado": "SCHEDULED", "local": "Barcelona",
                "visitante": "Real Sociedad", "escudo_local": None,
                "escudo_visitante": None, "goles_local": None,
                "goles_visitante": None, "jornada": 17,
                "estadio": "Camp Nou", "fuente": "BDFutbol"}
        base.update(extra)
        return base

    def test_duplicado_bdf_laliga_fuera_y_hereda_estadio(self):
        filas = self.sf.ventana_marcadores(
            [self._pd()], [self._bdf()], self.ahora)
        self.assertEqual(len(filas), 1)
        self.assertEqual(filas[0]["fecha"], "2026-12-19T20:00:00Z")
        self.assertEqual(filas[0]["estadio"], "Camp Nou")

    def test_goles_bdf_si_pd_aun_sin_resultado(self):
        filas = self.sf.ventana_marcadores(
            [self._pd()], [self._bdf(estado="FINISHED", goles_local=2,
                                     goles_visitante=0)], self.ahora)
        self.assertEqual(filas[0]["goles_local"], 2)
        self.assertEqual(filas[0]["estado"], "FINISHED")

    def test_bdf_sin_contraparte_se_conserva_hora_no_confirmada(self):
        filas = self.sf.ventana_marcadores([], [self._bdf()], self.ahora)
        self.assertEqual(len(filas), 1)
        self.assertIs(filas[0]["hora_confirmada"], False)

    def test_segunda_y_rfef_programados_hora_no_confirmada(self):
        extra = [
            self._bdf(id="bdf-2", competicion="Spanish Second Division",
                      codigo_competicion="BDF_spain-2",
                      local="Ceuta", visitante="Eibar"),
            self._bdf(id="bdf-3",
                      competicion="Primera Federación (1st RFEF)",
                      codigo_competicion="BDF_spain-rfef-1",
                      local="Lugo", visitante="Barakaldo"),
            self._bdf(id="bdf-4",
                      competicion="Primera Federación (1st RFEF)",
                      codigo_competicion="BDF_spain-rfef-1",
                      fecha="2026-12-13T15:30:00+00:00",
                      estado="FINISHED", goles_local=1, goles_visitante=0,
                      local="Lugo", visitante="Zamora"),
        ]
        filas = self.sf.ventana_marcadores([], extra, self.ahora)
        por_id = {f["id"]: f for f in filas}
        self.assertIs(por_id["bdf-2"]["hora_confirmada"], False)
        self.assertIs(por_id["bdf-3"]["hora_confirmada"], False)
        self.assertNotIn("hora_confirmada", por_id["bdf-4"])

    def test_datos_publicados_sin_fantasmas(self):
        datos = json.loads((RAIZ / "datos_marcadores.json").read_text(
            encoding="utf-8"))
        partidos = datos["partidos"]
        self.assertFalse(any(
            p["competicion"] == "Spanish First Division"
            for p in partidos))
        self.assertTrue(any(
            p.get("hora_confirmada") is False for p in partidos))
        # El Barça-Real Sociedad del 19 no reaparece el 20.
        self.assertFalse(any(
            p["fecha"].startswith("2026-12-20")
            and "Barcelona" in p["local"] for p in partidos))


class FrontendHoraTests(unittest.TestCase):
    def test_marcadores_y_calendario_no_inventan_hora(self):
        # Marcadores/calendario partidos en HTML+CSS+JS (PR #258).
        marcadores = "".join((RAIZ / n).read_text(encoding="utf-8")
                             for n in ("marcadores.html", "marcadores.css",
                                       "marcadores.js"))
        calendario = "".join((RAIZ / n).read_text(encoding="utf-8")
                             for n in ("calendario.html", "calendario.css",
                                       "calendario.js"))
        self.assertIn("HORA POR CONFIRMAR", marcadores)
        self.assertIn("hora_confirmada===false", marcadores)
        self.assertIn("hora por confirmar", calendario)
        # El calendario ya no descarta PD en días con BDF.
        self.assertNotIn("bdfLaLigaDays", calendario)
        self.assertIn("spanishSinDuplicados", calendario)

    def test_sw_v61(self):
        # v61 o posterior: fijarlo a la versión exacta dejaba la
        # suite en rojo desde la v62 sin que nada estuviera roto.
        import re
        sw = (RAIZ / "sw.js").read_text(encoding="utf-8")
        version = int(re.search(r"pelota-caliente-v(\d+)", sw).group(1))
        self.assertGreaterEqual(version, 61)


if __name__ == "__main__":
    unittest.main()
