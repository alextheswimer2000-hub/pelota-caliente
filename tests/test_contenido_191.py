"""Contenido/datos tras PR #190 (2026-12-19 21:53 UTC).

Medido en el top-100 publicado: 75/100 resúmenes propios y 86/100
imágenes. NBA 6/6, ACB 9/9 y Euroliga 6/6 en ambas, pero Ligue 1
0/3 y 0/3 (cupo reservado con indirectos de beIN/DAZN aunque había
candidatas directas), baloncesto genérico 0/1 (Kyrie Irving/Mavericks
fuera del apartado NBA) y las 14 sin foto concentradas en hosts que
bloquean (SPORT 5, DAZN 2, ESPN Deportes 2, beIN 1, indirectos 4),
más 6 vídeos/galerías/datos sin resumen posible en el relleno.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_191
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


class ClasificacionFranquiciasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_kyrie_mavericks_es_nba(self):
        titulo = ("Kyrie Irving deja su partido de regreso por "
                  "molestias en la rodilla izquierda")
        enlace = ("https://espndeportes.espn.com/basquetbol/nota/_/id/"
                  "17649110/mavericks-kyrie-irving-rodilla-lesion")
        self.assertEqual(
            self.r["clasificar"]("ESPN Deportes", titulo, enlace,
                                 "deportes"), "nba")
        self.assertEqual(
            self.r["clasificar_deporte"]("ESPN Deportes", titulo, enlace,
                                         "deportes"), "baloncesto")

    def test_acb_y_euroliga_por_club(self):
        self.assertEqual(
            self.r["clasificar"](
                "ESPN Deportes", "El Unicaja se mete en la Copa",
                "https://espndeportes.espn.com/basquetbol/nota/_/id/1",
                "deportes"), "acb")
        self.assertEqual(
            self.r["clasificar"](
                "ESPN Deportes", "El Panathinaikos gana en Atenas",
                "https://espndeportes.espn.com/basquetbol/nota/_/id/2",
                "deportes"), "euroliga")

    def test_categoria_fuente_sigue_mandando(self):
        # Un Doncic citado en una noticia ACB no la mueve a NBA.
        self.assertEqual(
            self.r["clasificar"](
                "MARCA · ACB", "Doncic, de visita en el WiZink",
                "https://www.marca.com/baloncesto/acb/x.html", "acb"),
            "acb")
        # El fútbol no se contamina con nombres parecidos.
        self.assertEqual(
            self.r["clasificar"](
                "Marca", "El Real Madrid gana en LaLiga",
                "https://www.marca.com/futbol/primera-division/x.html",
                "laliga"), "laliga")


class OrdenCandidatasPanelesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_paneles_antes_que_resto_tras_baloncesto(self):
        candidatas = [
            {"categoria": "laliga", "fecha": "2026-12-19T21:00:00+00:00",
             "titulo": "laliga-reciente"},
            {"categoria": "ligue1", "fecha": "2026-12-19T18:00:00+00:00",
             "titulo": "ligue1-panel"},
            {"categoria": "nba", "fecha": "2026-12-19T17:00:00+00:00",
             "titulo": "nba"},
            {"categoria": "general", "fecha": "2026-12-19T20:00:00+00:00",
             "titulo": "general"},
        ]
        orden = [c["titulo"]
                 for c in self.r["ordenar_candidatas"](candidatas)]
        self.assertEqual(
            orden,
            ["nba", "ligue1-panel", "laliga-reciente", "general"])

    def test_ligue1_antes_que_champions_y_presupuesto_futbol(self):
        candidatas = [
            {"categoria": "champions",
             "fecha": "2026-12-19T21:00:00+00:00",
             "titulo": "champions-reciente"},
            {"categoria": "ligue1",
             "fecha": "2026-12-19T15:00:00+00:00",
             "titulo": "ligue1-vieja"},
            {"categoria": "premier",
             "fecha": "2026-12-19T20:00:00+00:00",
             "titulo": "premier"},
            {"categoria": "seriea",
             "fecha": "2026-12-19T16:00:00+00:00",
             "titulo": "seriea"},
        ]
        orden = [c["titulo"]
                 for c in self.r["ordenar_candidatas"](candidatas)]
        # Champions en el grupo 2 desde 2026-12-20 (0/100 dos
        # ciclos seguidos): por fecha dentro del grupo.
        self.assertEqual(
            orden,
            ["ligue1-vieja", "champions-reciente", "seriea",
             "premier"])
        # Baloncesto agota su tope (8) y al fútbol le quedan >=4
        # del total de 12, sin subir el presupuesto contra Google.
        r = self.r
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 8
        r["RESOLUCIONES_POR_CATEGORIA"] = {"nba": 4, "acb": 4}
        self.assertFalse(r["puede_resolver_google"]("euroliga"))
        self.assertTrue(r["puede_resolver_google"]("ligue1"))


class CupoCalidadTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, comp, enlace, medio="MARCA", **extra):
        n = {"titulo": titulo, "medio": medio, "enlace": enlace,
             "fecha": "2026-12-19T18:00:00+00:00",
             "competicion": comp, "deporte": "futbol"}
        n.update(extra)
        return n

    def test_panel_prefiere_directa_resumible_a_indirecta(self):
        # 3 indirectos recientes de Ligue 1 no deben copar el cupo
        # si hay directas resumibles con foto en el pool.
        ns = [self._n(f"laliga{i}", "laliga",
                      f"https://www.marca.com/futbol/{i}")
              for i in range(20)]
        for i in range(3):
            ns.append(self._n(
                f"ligue1-indirecta{i}", "ligue1",
                f"https://news.google.com/rss/articles/CBMi{i}",
                medio="beIN SPORTS"))
        for i in range(3):
            ns.append(self._n(
                f"ligue1-directa{i}", "ligue1",
                f"https://www.marca.com/futbol/ligue1/{i}",
                imagen="foto.jpg", resumen_propio="Resumen propio."))
        sel = self.r["seleccionar_top_noticias"](ns, limite=10)
        ligue1 = [n["titulo"] for n in sel
                  if n["competicion"] == "ligue1"]
        self.assertEqual(
            sorted(ligue1),
            ["ligue1-directa0", "ligue1-directa1", "ligue1-directa2"])

    def test_topes_sin_foto_y_no_resumibles(self):
        ns = []
        for i in range(8):
            ns.append(self._n(f"sport{i}", "laliga",
                              f"https://www.sport.es/es/noticias/x-{i}",
                              medio="SPORT"))
        for i in range(6):
            ns.append(self._n(
                f"galeria{i}", "laliga",
                f"https://www.mundodeportivo.com/futbol/fotos/{i}",
                medio="Mundo Deportivo",
                imagen="foto.jpg"))
            ns[-1]["titulo"] = f"Las mejores fotos del partido {i}"
        for i in range(20):
            ns.append(self._n(f"as{i}", "laliga",
                              f"https://as.com/futbol/x-{i}-n/",
                              medio="AS", imagen="foto.jpg",
                              resumen_propio="Resumen propio."))
        sel = self.r["seleccionar_top_noticias"](ns, limite=15)
        self.assertEqual(len(sel), 15)
        self.assertLessEqual(
            sum(1 for n in sel if n["medio"] == "SPORT"), 3)
        self.assertLessEqual(
            sum(1 for n in sel if n["titulo"].startswith("Las mejores")),
            3)

    def test_directo_no_cuenta_en_tope_no_resumibles(self):
        ns = [self._n(f"as{i}", "laliga", f"https://as.com/futbol/{i}-n/",
                      medio="AS", imagen="foto.jpg",
                      resumen_propio="Resumen propio.")
              for i in range(5)]
        for i in range(5):
            ns.append(self._n(
                f"Equipo{i} - Rival{i}, en directo", "laliga",
                f"https://as.com/futbol/directo-{i}-d/", medio="AS",
                imagen="foto.jpg"))
        sel = self.r["seleccionar_top_noticias"](ns, limite=10)
        self.assertEqual(
            sum(1 for n in sel if "en directo" in n["titulo"]), 5)


if __name__ == "__main__":
    unittest.main()
