"""Contenido/datos tras PR #166 (2026-12-19).

Medido en el top-100 en vivo: 67/100 resúmenes propios y 88/100
imágenes, pero con titulares en inglés sin traducir colándose
(Gakpo por duplicado, Coventry, Chelsea femenino, McClaren,
rugby) y clasificaciones erróneas: Hypermotion y Primera RFEF
como LaLiga/general, Copa de la Reina en el cajón genérico y
una noticia del Barça como «deportes» por el alias sin acento.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_167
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


class TitularInglesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_cronicas_inglesas_reales_se_descartan(self):
        ingleses = [
            "Gakpo double sees Liverpool jump to third in PL table",
            "Cody Gakpo scores twice against Tottenham, sends "
            "Liverpool third",
            "Coventry earn late point to extend Bournemouth's "
            "winless run",
            "Chelsea ease past OH Leuven to reach Champions League "
            "quarter-finals",
            "Steve McClaren takes interim charge of Rotherham after "
            "Bruce sacking",
            "Sheehan treble as seven-try Leinster beat Glasgow",
            "Rui Hachimura, Derrick Jones Jr., Kris Dunn to make "
            "Nuggets debut Sat.",
            "Man City latest: 'Donnarumma problem looms over Maresca'",
        ]
        for titulo in ingleses:
            self.assertTrue(
                self.r["titular_probablemente_ingles"](titulo), titulo)

    def test_titulares_en_espanol_no_se_descartan(self):
        espanoles = [
            "El Atlético no quiere sustos en su estreno copero",
            "La sangría no acaba en los Thunder",
            "1-3: Mikautadze golpea dos veces y el Villarreal "
            "remonta en El Sadar",
            "Víctor Muñoz revoluciona Anfield",
            "El Dortmund pierde los papeles y el liderato",
            "Un derbi con aroma copero",
            "Pau Cubarsí ofreció el Golden Boy a la afición azulgrana",
        ]
        for titulo in espanoles:
            self.assertFalse(
                self.r["titular_probablemente_ingles"](titulo), titulo)


class ClasificacionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_hypermotion_y_rfef_no_son_laliga(self):
        casos = [
            ("Mundo Deportivo",
             "Burgos - Girona, en directo | LaLiga Hypermotion: "
             "Segunda división de fútbol",
             "https://www.mundodeportivo.com/futbol/laliga-hypermotion/x",
             "laliga2"),
            ("AS",
             "Primera RFEF hoy, en directo: resultados y partidos "
             "de la jornada 17",
             "https://as.com/futbol/primera-rfef/primera-rfef-hoy/",
             "rfef"),
            ("Mundo Deportivo",
             "0-1: El Madrid supera por la mínima al Argual para "
             "pasar a cuartos",
             "https://www.mundodeportivo.com/futbol/femenino/"
             "copa-reina/20261219/x.html",
             "femenino"),
        ]
        for medio, titulo, enlace, esperado in casos:
            self.assertEqual(
                self.r["clasificar"](medio, titulo, enlace, "general"),
                esperado, titulo)
            self.assertEqual(
                self.r["clasificar_deporte"](
                    medio, titulo, enlace, "general"),
                "futbol", titulo)

    def test_barca_sin_acento_es_futbol_laliga(self):
        medio = "SPORT"
        titulo = ("Pau Cubarsí ofreció el Golden Boy a la afición "
                  "azulgrana")
        enlace = ("https://www.sport.es/es/videos/barca/20261219/"
                  "pau-cubarsi-ofrecio-golden-boy/137676818.shtml")
        self.assertEqual(
            self.r["clasificar_deporte"](medio, titulo, enlace, "general"),
            "futbol")
        self.assertEqual(
            self.r["clasificar"](medio, titulo, enlace, "general"),
            "laliga")

    def test_insignias_portada_nuevas_categorias(self):
        # Portada partida en HTML+CSS+JS (PR #254).
        portada = ((RAIZ / "index.html").read_text(encoding="utf-8")
                       + (RAIZ / "portada.css").read_text(encoding="utf-8")
                       + (RAIZ / "portada.js").read_text(encoding="utf-8"))
        self.assertIn('"laliga2":"LALIGA HYPERMOTION"', portada)
        self.assertIn('"rfef":"PRIMERA / SEGUNDA RFEF"', portada)
        self.assertIn('"femenino":"FÚTBOL FEMENINO"', portada)


if __name__ == "__main__":
    unittest.main()
