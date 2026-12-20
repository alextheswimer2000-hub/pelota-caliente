"""Fuentes y navegación de NBA/ACB en las pestañas unificadas de Baloncesto."""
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
    # El recolector ejecuta la recogida al importarse; solo definiciones.
    corte = fuente.index("# Conservamos el último estado")
    # La sesión con reintentos no hace falta para clasificar.
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


class TestAcbNba(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()
        cls.index = (RAIZ / "index.html").read_text(encoding="utf-8")

    def test_fuentes_acb_en_espanol(self):
        acb = [f for f in self.r["FUENTES"] if f["categoria"] == "acb"]
        self.assertGreaterEqual(len(acb), 4)
        self.assertTrue(any("acb.com" in f["url"] for f in acb))

    def test_clasificacion_acb_y_nba(self):
        c = self.r["clasificar"]
        self.assertEqual(c("MARCA · ACB", "El Unicaja recupera a Nedovic",
                           "https://marca.com/baloncesto/acb/x", "acb"), "acb")
        self.assertEqual(c("AS", "El Madrid gana en la Liga Endesa",
                           "https://as.com/baloncesto/x", "general"), "acb")
        self.assertEqual(c("Eurohoops", "Doncic brilla en la NBA tras la ACB",
                           "https://x", "baloncesto"), "nba")
        self.assertEqual(c("ESPN Deportes · NBA", "Lakers ganan",
                           "https://x", "nba"), "nba")

    def test_cupo_acb_en_top(self):
        # ACB al final (más antiguas): sin cupo quedarían fuera del top.
        ns = ([{"competicion": "general", "deporte": "futbol",
                "medio": "Marca", "titulo": "f" + str(i)}
               for i in range(100)]
              + [{"competicion": "acb", "deporte": "baloncesto",
                  "medio": "ACB · Liga Endesa", "titulo": str(i)}
                 for i in range(8)])
        sel = self.r["seleccionar_top_noticias"](ns, 100)
        self.assertEqual(len(sel), 100)
        self.assertEqual(sum(1 for n in sel if n["competicion"] == "acb"), 6)

    def test_cupo_as_cuenta_como_espanol(self):
        # El medio publicado es el editor original («AS»), no la fuente
        # («AS · NBA»): si AS no cuenta como español, el cupo NBA lo
        # llenan Mundo Deportivo/MARCA aunque AS sea más reciente.
        ns = ([{"competicion": "nba", "deporte": "baloncesto",
                "medio": "AS", "titulo": "as-reciente"}]
              + [{"competicion": "nba", "deporte": "baloncesto",
                  "medio": "Mundo Deportivo", "titulo": "md" + str(i)}
                 for i in range(6)])
        sel = self.r["seleccionar_top_noticias"](ns, 6)
        self.assertIn("as-reciente", [n["titulo"] for n in sel])
        self.assertEqual(len(sel), 6)

    def test_pestanas_en_portada(self):
        for marca in (
            'id="baloncesto"', 'class="basket-tabs"',
            'role="tablist"', 'data-basket-tab="panel-basket-nba"',
            'data-basket-tab="panel-basket-acb"',
            'data-basket-tab="panel-basket-euroliga"',
            'id="noticias-nba"', 'id="noticias-acb"',
            'id="noticias-euroliga"', 'id="noticias-basket"',
            'aria-selected="true"', 'role="tabpanel"',
        ):
            self.assertIn(marca, self.index)

        # Ya no hay anclas a secciones separadas: las competiciones
        # se muestran dentro de paneles de la misma sección.
        for obsolete in ('id="acb"', 'id="nba"', 'id="euroliga"',
                         'class="basket-subnav"'):
            self.assertNotIn(obsolete, self.index)



if __name__ == "__main__":
    unittest.main()
