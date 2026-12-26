"""Contenido/datos tras PR #161 (2026-12-19).

Medido en vivo 20:19 UTC: 66/100 resúmenes, 86/100 imágenes, pero
paneles de portada vacíos (Champions 0, Europa League 0, Ligue 1 0,
Serie A 1), «general» 21/100 por URLs con guiones que las reglas no
veían (/premier-league/, /serie-a/), Olé forzando «argentina» (boxeo
incluido), NHL como «deportes» y SPORT 8/100 sin resumen ni foto.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_paneles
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


class ClasificacionPanelesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()
        cls.c = staticmethod(cls.r["clasificar"])
        cls.d = staticmethod(cls.r["clasificar_deporte"])

    def test_url_con_guiones_clasifica(self):
        casos = [
            ("SPORT", "Víctor Muñoz revoluciona Anfield",
             "https://www.sport.es/es/noticias/premier-league/x",
             "general", "premier", "futbol"),
            ("Mundo Deportivo", "1-1: Milan y Como se neutralizan",
             "https://www.mundodeportivo.com/futbol/serie-a/20261219/x",
             "general", "seriea", "futbol"),
            ("SPORT", "Como y Milan se anulan en la lucha por el Scudetto",
             "https://www.sport.es/es/noticias/futbol-internacional/x",
             "general", "seriea", "futbol"),
            ("AS", "El Leverkusen vuela al liderato",
             "https://as.com/futbol/internacional/x",
             "general", "bundesliga", "futbol"),
            ("Mundo Deportivo", "El Atlético viaja a Vigo",
             "https://www.mundodeportivo.com/futbol/atletico-madrid/x",
             "general", "laliga", "futbol"),
            ("BBC Sport · Fútbol", "Donnarumma slips up for Man City",
             "https://www.bbc.co.uk/sport/football/articles/x",
             "general", "premier", "futbol"),
        ]
        for medio, titulo, enlace, base, comp, deporte in casos:
            self.assertEqual(self.c(medio, titulo, enlace, base), comp, titulo)
            self.assertEqual(self.d(medio, titulo, enlace, base), deporte, titulo)

    def test_ole_no_fuerza_argentina(self):
        self.assertEqual(
            self.c("Olé", "Video: el saludo de Nico Paz con Modric en Milan",
                   "https://www.ole.com.ar/futbol-internacional/x.html",
                   "argentina"), "seriea")
        self.assertEqual(
            self.c("Olé", "La revancha que sacudiría el mundo del boxeo",
                   "https://www.ole.com.ar/boxeo/x.html", "argentina"),
            "deportes")
        self.assertEqual(
            self.d("Olé", "La revancha del boxeo",
                   "https://www.ole.com.ar/boxeo/x.html", "argentina"),
            "boxeo")
        # Lo argentino de verdad se queda en argentina.
        self.assertEqual(
            self.c("Olé", "Confirmado el nuevo entrenador de Independiente",
                   "https://www.ole.com.ar/futbol-primera/x.html",
                   "argentina"), "argentina")

    def test_nhl_y_mls(self):
        self.assertEqual(
            self.d("ESPN Deportes", "Flames vs. Panthers en vivo",
                   "https://espndeportes.espn.com/nhl/juego/_/juegoId/1",
                   "deportes"), "hockey")
        self.assertEqual(
            self.c("Sports Illustrated", "Müller destroza a la MLS",
                   "https://www.si.com/es-us/x", "general"),
            "internacional")
        self.assertEqual(
            self.d("Sports Illustrated", "Müller destroza a la MLS",
                   "https://www.si.com/es-us/x", "general"), "futbol")

    def test_baloncesto_no_se_contamina(self):
        self.assertEqual(
            self.c("MARCA · ACB", "El Real Madrid gana en la Liga Endesa",
                   "https://www.marca.com/baloncesto/acb/x", "acb"), "acb")
        self.assertEqual(
            self.c("Eurohoops", "Doncic brilla en la NBA",
                   "https://www.eurohoops.net/x", "baloncesto"), "nba")


class CupoPanelesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, i, comp, fecha="2026-12-19T18:00:00+00:00", **extra):
        n = {"titulo": f"{comp}{i}", "medio": "MARCA",
             "enlace": f"https://www.marca.com/{comp}/{i}",
             "fecha": fecha, "competicion": comp, "deporte": "futbol"}
        n.update(extra)
        return n

    def test_paneles_no_quedan_vacios(self):
        # 120 de LaLiga recientes expulsaban a Champions/Serie A/Ligue 1.
        ns = [self._n(i, "laliga") for i in range(120)]
        for comp in ("champions", "seriea", "ligue1", "europa-league"):
            ns += [self._n(i, comp) for i in range(5)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=100)
        self.assertEqual(len(sel), 100)
        for comp in ("champions", "seriea", "ligue1", "europa-league"):
            self.assertEqual(
                sum(1 for n in sel if n["competicion"] == comp), 3, comp)

    def test_panel_no_resucita_noticias_viejas(self):
        ns = [self._n(i, "laliga") for i in range(120)]
        ns += [self._n(i, "champions", fecha="2026-11-01T18:00:00+00:00")
               for i in range(5)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=100)
        self.assertEqual(
            sum(1 for n in sel if n["competicion"] == "champions"), 0)

    def test_tope_espn_com_no_toca_espndeportes(self):
        ns = [self._n(i, "premier",
                      enlace=f"https://www.espn.com/soccer/{i}")
              for i in range(6)]
        ns += [self._n(100 + i, "nba", deporte="baloncesto",
                       enlace=f"https://espndeportes.espn.com/nba/{i}")
               for i in range(6)]
        ns += [self._n(200 + i, "laliga") for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=15)
        espn = [n for n in sel if "www.espn.com" in n["enlace"]]
        espn_es = [n for n in sel if "espndeportes" in n["enlace"]]
        # Tras #325: espn.com sin foto ni resumen no entra por
        # frescura si hay pool (antes ocupaba su tope de 3);
        # ESPN Deportes NBA sigue con su cupo intacto.
        self.assertEqual(len(espn), 0)
        self.assertEqual(len(espn_es), 6)


class EtiquetasTests(unittest.TestCase):
    def test_etiquetas_competicion_y_badges(self):
        # Estadísticas editoriales partida en HTML+CSS+JS (PR #261).
        stats = "".join((RAIZ / n).read_text(encoding="utf-8")
                        for n in ("estadisticas-editoriales.html",
                                  "estadisticas-editoriales.css",
                                  "estadisticas-editoriales.js"))
        for clave in ('seriea:"Serie A"', 'ligue1:"Ligue 1"',
                      '"europa-league":"Europa League"'):
            self.assertIn(clave, stats)
        # Portada partida en HTML+CSS+JS (PR #254).
        index = ((RAIZ / "index.html").read_text(encoding="utf-8")
                       + (RAIZ / "portada.css").read_text(encoding="utf-8")
                       + (RAIZ / "portada.js").read_text(encoding="utf-8"))
        self.assertIn('"hockey":"HOCKEY HIELO"', index)
        self.assertIn('"boxeo":"BOXEO"', index)


if __name__ == "__main__":
    unittest.main()
