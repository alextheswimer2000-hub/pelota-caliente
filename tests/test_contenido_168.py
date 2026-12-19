"""Contenido/datos tras PR #167 (2026-12-19).

Medido en el top-100 de las 20:48 UTC (67/100 resúmenes propios,
86/100 imágenes): 8 titulares no estaban en español (BBC,
Guardian, Sky, Eurohoops /en/ y un portugués de OneFootball),
el directo de Google News escapaba de la deduplicación
(Almería-Valladolid x2, Real Sociedad B-Córdoba resumen+directo),
la Liga Nacional argentina de básquet salía como fútbol
argentino y el cupo de baloncesto reservaba una noticia del
2026-11-21.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_168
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


class TitularNoEspanolTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_titulares_reales_no_espanoles_se_descartan(self):
        casos = [
            ("Spurs denied 'clear penalty' in Liverpool defeat - De Zerbi",
             "https://www.bbc.co.uk/sport/football/videos/cvn0d07gz05jo"),
            ("European football: Afonso Moreira double sends Leverkusen "
             "top; Milan held by Como",
             "https://www.theguardian.com/football/2026/dec/19/x"),
            ("Donnarumma slips up again to leave questions over Man City "
             "keeper",
             "https://www.bbc.co.uk/sport/football/articles/ckq6e6jmd102o"),
            ("Maresca admits he was 'shaking' after Donnarumma error",
             "https://www.skysports.com/football/news/11095/13625888/x"),
            ("Turk Telekom lands Akwasi Yeboah",
             "https://www.eurohoops.net/en/eurocup/2051915/x/"),
            ("Harden passes Bryant for 50-point games",
             "https://www.bbc.co.uk/sport/basketball/articles/cwx2e8y1lr8lo"),
            ("Melhores momentos: Leipzig 2 x 0 Dortmund (Bundesliga)",
             "https://onefootball.com/es/video/melhores-momentos-x"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(
                self.r["titular_probablemente_ingles"](titulo, enlace),
                titulo)

    def test_espanol_de_fuentes_en_espanol_no_se_descarta(self):
        casos = [
            ("Scariolo, hasta 2030 en el Hapoel",
             "https://www.eurohoops.net/es/euroleague/2050000/x/"),
            ("La sangría no acaba en los Thunder",
             "https://espndeportes.espn.com/basquetbol/nba/nota/x"),
            ("El Atlético no quiere sustos en su estreno copero",
             "https://www.mundodeportivo.com/futbol/atletico/x.html"),
            ("Víctor Muñoz revoluciona Anfield",
             "https://www.sport.es/es/noticias/futbol-internacional/x"),
        ]
        for titulo, enlace in casos:
            self.assertFalse(
                self.r["titular_probablemente_ingles"](titulo, enlace),
                titulo)


class DeduplicarDirectosTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_directo_google_no_escapa(self):
        noticias = [
            {"titulo": "Almería - Valladolid, en directo: LaLiga "
                       "Hypermotion, hoy en vivo",
             "enlace": "https://as.com/futbol/segunda/x-d/",
             "fecha": "2026-12-19T20:41:29+00:00", "imagen": "a.jpg"},
            {"titulo": "Almería - Valladolid, en directo | Última hora "
                       "de LALIGA Hypermotion en vivo hoy",
             "enlace": "https://news.google.com/rss/articles/CBMi",
             "fecha": "2026-12-19T18:30:00+00:00"},
        ]
        resultado, descartadas = self.r["deduplicar_directos"](noticias)
        self.assertEqual(descartadas, 1)
        self.assertEqual(len(resultado), 1)
        self.assertIn("as.com", resultado[0]["enlace"])

    def test_resumen_y_directo_mismo_partido(self):
        noticias = [
            {"titulo": "Real Sociedad B 2 - Córdoba 2: resumen, goles "
                       "y resultado",
             "enlace": "https://as.com/futbol/segunda/x-en-directo-d/",
             "fecha": "2026-12-19T19:52:59+00:00", "imagen": "a.jpg"},
            {"titulo": "Real Sociedad B - Córdoba, en directo | LaLiga "
                       "Hypermotion",
             "enlace": "https://www.mundodeportivo.com/futbol/x.html",
             "fecha": "2026-12-19T19:31:30+00:00", "imagen": "b.jpg"},
        ]
        resultado, descartadas = self.r["deduplicar_directos"](noticias)
        self.assertEqual(descartadas, 1)
        self.assertEqual(len(resultado), 1)

    def test_cronicas_distintas_no_se_tocan(self):
        noticias = [
            {"titulo": "El Dortmund pierde los papeles y el liderato",
             "enlace": "https://www.sport.es/es/noticias/x",
             "fecha": "2026-12-19T19:53:02+00:00"},
            {"titulo": "Dortmund cae ante el RB Leipzig con dos "
                       "expulsiones y pierde la cima",
             "enlace": "https://news.google.com/rss/articles/CBMi",
             "fecha": "2026-12-19T19:29:28+00:00"},
        ]
        resultado, descartadas = self.r["deduplicar_directos"](noticias)
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(resultado), 2)


class ClasificacionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_basquet_argentino_es_baloncesto(self):
        medio = "Olé"
        titulo = ("Liga Nacional: el campeón Gimnasia de CR venció a "
                  "Olímpico de visitante y sigue de racha")
        enlace = ("https://www.ole.com.ar/basquet/liga-nacional-"
                  "campeon-gimnasia-cr_0_x.html")
        self.assertEqual(
            self.r["clasificar_deporte"](medio, titulo, enlace,
                                         "argentina"),
            "baloncesto")
        self.assertEqual(
            self.r["clasificar"](medio, titulo, enlace, "argentina"),
            "baloncesto")


class CupoFrescuraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_cupo_baloncesto_no_reserva_noticia_de_hace_un_mes(self):
        noticias = []
        # 100 noticias de fútbol de hoy llenan el top cronológico.
        for i in range(100):
            noticias.append({
                "titulo": f"Noticia de fútbol {i}", "medio": "AS",
                "enlace": f"https://as.com/futbol/{i}",
                "fecha": "2026-12-19T20:00:00+00:00",
                "competicion": "laliga", "deporte": "futbol"})
        noticias.append({
            "titulo": "Harden passes Bryant for 50-point games",
            "medio": "BBC Sport · Baloncesto",
            "enlace": "https://www.bbc.co.uk/sport/basketball/x",
            "fecha": "2026-11-21T09:10:18+00:00",
            "competicion": "baloncesto", "deporte": "baloncesto"})
        noticias.append({
            "titulo": "Scariolo, hasta 2030 en el Hapoel",
            "medio": "Diario AS",
            "enlace": "https://as.com/baloncesto/euroliga/x",
            "fecha": "2026-12-19T17:30:00+00:00",
            "competicion": "euroliga", "deporte": "baloncesto"})
        seleccionadas = self.r["seleccionar_top_noticias"](noticias)
        titulos = [n["titulo"] for n in seleccionadas]
        self.assertEqual(len(seleccionadas), 100)
        self.assertNotIn("Harden passes Bryant for 50-point games",
                         titulos)
        self.assertIn("Scariolo, hasta 2030 en el Hapoel", titulos)


if __name__ == "__main__":
    unittest.main()


class Seguimiento169Tests(unittest.TestCase):
    """Residuales medidos en el top-100 de las 20:55 UTC tras #169."""

    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_sky_live_blog_con_de_zerbi_se_descarta(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "Spurs latest: De Zerbi backs Solanke to rediscover form "
            "despite Liverpool misses",
            "https://www.skysports.com/football/live-blog/11095/x"))

    def test_pagina_resultados_en_vivo_se_descarta(self):
        for titulo in (
                "Flames vs. Panthers (19 de Dic., 2026) Resultados "
                "en Vivo",
                "Iowa vs. Tennessee (19 de Dic., 2026) Resultados "
                "en Vivo"):
            self.assertTrue(
                self.r["titulo_es_pagina_partido"](titulo), titulo)
        self.assertFalse(self.r["titulo_es_pagina_partido"](
            "Barcelona - Real Sociedad, en directo: LaLiga EA Sports, "
            "hoy en vivo"))
