"""Euroliga con categoría y cupo propios (2026-12-19).

Antes la Euroliga caía en el cajón genérico «baloncesto» («Euroliga y
más»): sin fuentes propias, sin categoría y compartiendo el cupo de 6
del baloncesto genérico, así que su apartado no existía como tal.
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


class TestEuroliga(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()
        # Portada partida en HTML+CSS+JS (PR #254): leer las tres piezas.
        cls.index = ((RAIZ / "index.html").read_text(encoding="utf-8")
                       + (RAIZ / "portada.css").read_text(encoding="utf-8")
                       + (RAIZ / "portada.js").read_text(encoding="utf-8"))

    def test_fuentes_euroliga_en_espanol(self):
        eu = [f for f in self.r["FUENTES"] if f["categoria"] == "euroliga"]
        self.assertGreaterEqual(len(eu), 4)
        for dominio in ("marca.com", "as.com", "mundodeportivo.com",
                        "eurohoops.net"):
            self.assertTrue(any(dominio in f["url"] for f in eu), dominio)

    def test_clasificacion_euroliga(self):
        c = self.r["clasificar"]
        # La categoría de la fuente manda aunque el titular no lo diga.
        self.assertEqual(c("MARCA · Euroliga", "El Barça cae en Kaunas",
                           "https://marca.com/baloncesto/euroliga/x",
                           "euroliga"), "euroliga")
        # Sin categoría propia: Euroliga/EuroLeague en titular o URL.
        self.assertEqual(c("Eurohoops", "Real Madrid gana al Fenerbahce",
                           "https://www.eurohoops.net/en/euroleague/1/",
                           "baloncesto"), "euroliga")
        self.assertEqual(c("AS", "El Madrid gana en la Euroliga",
                           "https://as.com/baloncesto/x", "general"),
                         "euroliga")
        # NBA sigue ganando a una mención pasada a la Euroliga (Doncic)
        # y la ACB no se contamina.
        self.assertEqual(c("Eurohoops", "Doncic brilla en la NBA tras la Euroliga",
                           "https://x", "baloncesto"), "nba")
        self.assertEqual(c("AS", "El Madrid gana en la Liga Endesa",
                           "https://as.com/baloncesto/x", "general"), "acb")
        # El deporte sigue siendo «baloncesto».
        self.assertEqual(self.r["clasificar_deporte"](
            "MARCA · Euroliga", "El Barça cae", "https://x", "euroliga"),
            "baloncesto")

    def test_cupo_propio_en_top_100(self):
        # Euroliga al final (más antigua) y genérico también: cada uno
        # conserva su cupo de 6 sin comerse el del otro ni el de ACB/NBA.
        def bloque(comp, n, medio="MARCA · Euroliga"):
            return [{"competicion": comp, "deporte": "baloncesto",
                     "medio": medio, "titulo": comp + str(i)}
                    for i in range(n)]
        ns = ([{"competicion": "general", "deporte": "futbol",
                "medio": "Marca", "titulo": "f" + str(i)}
               for i in range(120)]
              + bloque("baloncesto", 8, "Eurohoops")
              + bloque("euroliga", 8)
              + bloque("nba", 8, "AS · NBA")
              + bloque("acb", 8, "ACB · Liga Endesa"))
        sel = self.r["seleccionar_top_noticias"](ns, 100)
        self.assertEqual(len(sel), 100)
        # Cupo garantizado de 6 por apartado; desde el tope por
        # medio (30, tanda 290) el relleno puede traer alguna
        # pieza más de baloncesto antes que la 31ª del mismo
        # medio de fútbol, y eso es diversidad buscada, no un
        # cupo roto: nunca menos de 6.
        for comp in ("baloncesto", "euroliga", "nba", "acb"):
            self.assertGreaterEqual(
                sum(1 for n in sel if n["competicion"] == comp), 6, comp)

    def test_apartado_en_portada(self):
        for marca in ('id="baloncesto"', 'class="basket-tabs"',
                      'data-basket-tab="panel-basket-euroliga"',
                      'id="noticias-euroliga"', 'role="tablist"'):
            self.assertIn(marca, self.index)
        for marca in ('"euroliga":"EUROLIGA"', "esEuroliga",
                      'a.className="card comp-"+comp'):
            self.assertIn(marca, self.index)
        self.assertNotIn("Euroliga y más", self.index)


if __name__ == "__main__":
    unittest.main()
