"""Resúmenes propios y fotos NBA/ACB/Euroliga (2026-12-19).

NBA y ACB salían 0/6 con resumen y 0/6 con imagen: sus fuentes son
Google News, el presupuesto de resolución (12/ejecución) se lo
gastaban antes las fuentes de fútbol en orden de lista y el enlace
indirecto quedaba no resumible y sin búsqueda de foto. Euroliga
(Eurohoops, enlace directo) salía 6/6 en ambas.

Uso: python3 tests/test_basket_resumenes_fotos.py
"""
import pathlib
import sys
import types
import unittest
from datetime import datetime, timezone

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
    sys.modules.setdefault("urllib3.util", types.ModuleType("urllib3.util"))
    fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
    # El recolector ejecuta la recogida al importarse; solo definiciones.
    corte = fuente.index("# Conservamos el último estado")
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


def noticia(competicion, deporte, titulo, fecha="2026-12-19T18:00:00+00:00",
            enlace=None, resumen=None, imagen=None):
    n = {
        "titulo": titulo,
        "medio": "Medio",
        "enlace": enlace or ("https://medio.example/" + titulo),
        "fecha": fecha,
        "competicion": competicion,
        "deporte": deporte,
    }
    if resumen:
        n["resumen_propio"] = resumen
    if imagen:
        n["imagen"] = imagen
    return n


class OrdenCandidatasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_baloncesto_primero_y_por_fecha(self):
        candidatas = [
            {"categoria": "laliga", "fecha": "2026-12-19T19:00:00+00:00",
             "titulo": "futbol-reciente"},
            {"categoria": "acb", "fecha": "2026-12-19T17:00:00+00:00",
             "titulo": "acb-vieja"},
            {"categoria": "nba", "fecha": "2026-12-19T18:30:00+00:00",
             "titulo": "nba-reciente"},
            {"categoria": "general", "fecha": "2026-12-19T18:00:00+00:00",
             "titulo": "futbol-viejo"},
            {"categoria": "baloncesto",
             "fecha": "2026-12-19T18:45:00+00:00", "titulo": "euroliga"},
        ]
        orden = [c["titulo"] for c in self.r["ordenar_candidatas"](candidatas)]
        self.assertEqual(
            orden,
            ["euroliga", "nba-reciente", "acb-vieja",
             "futbol-reciente", "futbol-viejo"])

    def test_presupuesto_por_liga_y_total(self):
        r = self.r
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 0
        r["RESOLUCIONES_POR_CATEGORIA"] = {}
        puede = r["puede_resolver_google"]
        self.assertTrue(puede("nba"))
        self.assertTrue(puede("laliga"))
        # NBA agota su tope de liga: ACB y el resto conservan hueco.
        r["RESOLUCIONES_POR_CATEGORIA"] = {"nba": 4}
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 4
        self.assertFalse(puede("nba"))
        self.assertTrue(puede("acb"))
        self.assertTrue(puede("euroliga"))
        self.assertTrue(puede("laliga"))
        # Baloncesto agota su tope conjunto: queda hueco para el resto.
        r["RESOLUCIONES_POR_CATEGORIA"] = {"nba": 4, "acb": 4, "euroliga": 2}
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 10
        self.assertFalse(puede("acb"))
        self.assertFalse(puede("euroliga"))
        self.assertFalse(puede("baloncesto"))
        self.assertTrue(puede("laliga"))
        # Total agotado: nadie resuelve, sin saltarse el límite.
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 12
        self.assertFalse(puede("laliga"))
        self.assertFalse(puede("nba"))

    def test_sin_presupuesto_devuelve_enlace_indirecto(self):
        r = self.r
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 12
        r["RESOLUCIONES_POR_CATEGORIA"] = {}
        enlace = "https://news.google.com/rss/articles/CBMiEjemplo?oc=5"
        # Sin presupuesto no hay llamada de red: vuelve tal cual y la
        # noticia queda no resumible esta pasada, como hasta ahora.
        self.assertEqual(r["enlace_publicacion"](enlace, "nba"), enlace)
        self.assertEqual(
            r["motivo_no_resumible"](enlace, "Doncic brilla"),
            "enlace_indirecto")

    def test_diagnostico_baloncesto(self):
        noticias = [
            noticia("nba", "baloncesto", "a", resumen="r", imagen="i.jpg"),
            noticia("nba", "baloncesto", "b",
                    enlace="https://news.google.com/rss/articles/x"),
            noticia("acb", "baloncesto", "c"),
            noticia("euroliga", "baloncesto", "d",
                    resumen="r", imagen="i.jpg"),
            noticia("laliga", "futbol", "e"),
        ]
        diag = self.r["baloncesto_por_competicion"](noticias)
        self.assertEqual(diag["nba"], {
            "total": 2, "con_resumen_propio": 1, "con_imagen": 1,
            "enlace_indirecto": 1})
        self.assertEqual(diag["acb"]["total"], 1)
        self.assertEqual(diag["euroliga"]["con_resumen_propio"], 1)
        self.assertEqual(diag["baloncesto"]["total"], 0)
        # Espejo exacto en el generador: el diagnóstico no diverge.
        self.assertEqual(diag, gen.baloncesto_por_competicion(noticias))


class PrioridadGeneradorTests(unittest.TestCase):
    def test_es_baloncesto(self):
        self.assertTrue(gen.es_baloncesto(noticia("nba", "baloncesto", "a")))
        self.assertTrue(gen.es_baloncesto(noticia("acb", "baloncesto", "a")))
        # Euroliga: competición «baloncesto» de Eurohoops/BBC.
        self.assertTrue(
            gen.es_baloncesto(noticia("baloncesto", "baloncesto", "a")))
        self.assertFalse(gen.es_baloncesto(noticia("laliga", "futbol", "a")))
        self.assertFalse(gen.es_baloncesto(noticia("tenis", "tenis", "a")))

    def test_cuota_baloncesto_antes_que_futbol(self):
        pendientes = [
            noticia("laliga", "futbol", "futbol"),
            noticia("tenis", "tenis", "tenis"),
            noticia("acb", "baloncesto", "acb"),
            noticia("general", "deportes", "general"),
            noticia("nba", "baloncesto", "nba"),
        ]
        orden = [n["titulo"] for n in sorted(
            pendientes, key=gen.prioridad_resumen)]
        self.assertEqual(orden[:2], ["acb", "nba"])
        self.assertEqual(orden[2:], ["futbol", "general", "tenis"])

    def test_fotos_baloncesto_sin_imagen_primero(self):
        ahora = datetime(2026, 12, 19, 20, 0, tzinfo=timezone.utc)
        noticias = [
            noticia("laliga", "futbol", "futbol-resumida",
                    fecha="2026-12-19T19:30:00+00:00", resumen="r"),
            noticia("nba", "baloncesto", "nba-sin-resumen",
                    fecha="2026-12-19T18:00:00+00:00"),
            noticia("acb", "baloncesto", "acb-resumida",
                    fecha="2026-12-19T17:00:00+00:00", resumen="r"),
            noticia("nba", "baloncesto", "nba-con-foto",
                    fecha="2026-12-19T19:45:00+00:00", imagen="i.jpg"),
            noticia("acb", "baloncesto", "acb-indirecta",
                    enlace="https://news.google.com/rss/articles/x"),
        ]
        orden = [n["titulo"] for n in gen.candidatas_imagen(
            noticias, {}, ahora)]
        # Baloncesto primero (resumida antes que sin resumir), luego
        # el resto; con foto e indirectas fuera, como hasta ahora.
        self.assertEqual(
            orden, ["acb-resumida", "nba-sin-resumen", "futbol-resumida"])

    def test_cola_editorial_baloncesto_resumible_primero(self):
        noticias = [
            noticia("laliga", "futbol", "futbol"),
            noticia("nba", "baloncesto", "nba-directo en directo"),
            noticia("acb", "baloncesto", "acb"),
            noticia("baloncesto", "baloncesto", "euroliga",
                    resumen="ya tiene"),
        ]
        cola = gen.construir_cola_editorial(noticias)
        titulos = [n["titulo"] for n in cola["noticias"]]
        # Resumible de baloncesto, resumible de fútbol y el directo
        # al final aunque sea de baloncesto; la resumida no entra.
        self.assertEqual(titulos, ["acb", "futbol", "nba-directo en directo"])


if __name__ == "__main__":
    unittest.main()
