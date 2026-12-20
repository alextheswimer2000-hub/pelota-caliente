"""Contenido/datos tras PR #224 (2026-12-20 00:49 CET).

Medido en vivo (noticias.json 2026-12-19 23:49 UTC): 90/100
resúmenes propios, 93/100 imágenes; NBA 7 (6 con resumen, el
directo sin él), ACB 12/12 y Euroliga 7/7 en resumen y foto.
Pero el top-100 traía el mismo hecho dos veces con titular
distinto (Warren deja el Paris Basketball x2, sanción UEFA al
Marsella x2, récord de triples del Unicaja x2, vacaciones de
Lamine en Dubai x2), la ficha «AC Milan - Como, Resultado,
Info del Partido» (Forza Football, sin foto ni resumen) en el
cupo Serie A, «La portada de SPORT de hoy» como noticia, el
titular en inglés «Serie A official line-ups: Milan vs. Como»
(Yahoo), Champions 0/100 (27 candidatas vía Google sin
resolver) y el panel Bundesliga reservado 0/3 en foto (SPORT
+ 2 de fcbayern.com). Fabrizio Romano: 16 posts sin resumen
propio y todos etiquetados «pendiente de confirmación»,
incluido el oficial de Zinchenko y las crónicas de resultados.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_225
"""
import json
import pathlib
import re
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
    sys.modules.setdefault("urllib3.util",
                           types.ModuleType("urllib3.util"))
    fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
    corte = fuente.index("# Conservamos el último estado")
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


def noticia(titulo, competicion, fecha="2026-12-19T20:00:00+00:00",
            **extra):
    n = {"titulo": titulo, "medio": "AS",
         "enlace": "https://as.com/x/" + re.sub(r"\W+", "-", titulo.lower()),
         "fecha": fecha, "competicion": competicion,
         "deporte": "futbol", "imagen": "https://img.example/x.jpg",
         "resumen_propio": "Resumen propio de la pieza."}
    n.update(extra)
    return n


class MismoHechoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _titulos(self, noticias):
        resultado, _ = self.r["deduplicar_casi_identicas"](noticias)
        return [n["titulo"] for n in resultado]

    def test_warren_marsella_unicaja_lamine_un_solo_hueco(self):
        noticias = [
            noticia("Sorpresa en la Euroliga: T.J. Warren se "
                    "desvincula del Paris Basketball", "euroliga"),
            noticia("TJ Warren deja Paris Basketball tras media "
                    "temporada", "euroliga", medio="Eurohoops"),
            noticia("La UEFA sanciona al Marsella: jugará sin "
                    "público el resto de la Europa League",
                    "europa-league"),
            noticia("La UEFA impone una dura sanción al Olympique "
                    "de Marsella", "europa-league",
                    medio="beIN SPORTS"),
            noticia("El Unicaja iguala el récord histórico de "
                    "triples en la Liga Endesa", "acb"),
            noticia("El Unicaja se mete en la pelea por la Copa "
                    "con récord de triples", "acb"),
            noticia("Lamine Yamal se va de vacaciones a Dubai con "
                    "un fisio del Barça", "laliga"),
            noticia("Fermín y Lamine, juntos de vacaciones con "
                    "sus parejas a Dubai", "general",
                    imagen=None, resumen_propio=None),
            # La misma sanción sin nombrarla: «sin público».
            noticia("Marsella jugará sus partidos en casa sin "
                    "público en la Europa League", "europa-league"),
        ]
        titulos = self._titulos(noticias)
        self.assertEqual(len(titulos), 4)
        # Se queda la tarjeta con resumen y foto.
        self.assertIn("Lamine Yamal se va de vacaciones a Dubai "
                      "con un fisio del Barça", titulos)

    def test_guardas_no_fusionan_piezas_distintas(self):
        noticias = [
            # 1x1 de cada equipo: piezas distintas.
            noticia("El 1x1 del Barça ante la Real Sociedad",
                    "laliga"),
            noticia("El 1x1 de la Real Sociedad ante el Barça",
                    "laliga"),
            # Crónica con marcador + jugada suelta del partido.
            noticia("Barcelona 3-0 Real Sociedad: resumen, goles "
                    "y resultado", "laliga"),
            noticia("El patadón de Gerard Martín en la victoria "
                    "de Barcelona ante Real Sociedad", "laliga"),
            # Vídeos de goles de partidos distintos.
            noticia("TODOS LOS GOLES: Liverpool vs Tottenham "
                    "Hotspur | Premier League", "premier"),
            noticia("TODOS LOS GOLES: Manchester City vs Hull "
                    "City | Premier League", "premier"),
            # Sanciones distintas: UEFA (Europa League) y DNCG
            # (Ligue 1) al mismo club no son el mismo hecho.
            noticia("La UEFA impone una dura sanción al Olympique "
                    "de Marsella", "europa-league"),
            noticia("Ligue 1: Olympique de Marsella y Lyon "
                    "reciben sanciones de la DNCG con consecuencias "
                    "muy diferentes", "ligue1"),
            # Dos jugadas del mismo partido.
            noticia("De lo mejor del año: la atajada top de "
                    "Cardozo ante Driussi en Belgrano vs River",
                    "argentina"),
            noticia("La sutileza de Driussi para el primer gol de "
                    "River ante Belgrano", "argentina"),
        ]
        self.assertEqual(len(self._titulos(noticias)),
                         len(noticias))


class BasuraFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_ficha_forza_y_portada_sport_fuera(self):
        r = self.r
        titulo = "AC Milan - Como, Resultado, Info del Partido"
        enlace = "https://forzafootball.com/es/match/ac-milan-como-1"
        self.assertTrue(r["titulo_es_pagina_datos"](titulo, enlace))
        self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                         "pagina_de_datos")
        self.assertTrue(r["titulo_es_pagina_datos"](
            "La portada de SPORT de hoy, domingo 20 de diciembre "
            "de 2026", "https://news.google.com/rss/articles/x"))
        # Una crónica legítima no cae.
        self.assertFalse(r["titulo_es_pagina_datos"](
            "El Bayern gana 2-0 al Bremen y cierra el año líder",
            "https://fcbayern.com/es/noticias/2026/12/x"))

    def test_titular_yahoo_en_ingles_fuera(self):
        r = self.r
        self.assertTrue(r["titular_probablemente_ingles"](
            "Serie A official line-ups: Milan vs. Como",
            "https://sports.yahoo.com/soccer/articles/x.html"))
        self.assertFalse(r["titular_probablemente_ingles"](
            "Lamine Yamal se va de vacaciones a Dubai con un "
            "fisio del Barça", "https://www.mundodeportivo.com/x"))

    def test_presupuesto_resolucion_para_champions(self):
        # Baloncesto ya saturado: su tope baja a 6 de 12 y el
        # fútbol (Champions incluido) conserva >=6 resoluciones.
        r = self.r
        self.assertEqual(r["MAX_RESOLUCIONES_BALONCESTO"], 6)
        r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"] = 6
        r["RESOLUCIONES_POR_CATEGORIA"] = {"nba": 3, "acb": 3}
        self.assertFalse(r["puede_resolver_google"]("euroliga"))
        self.assertTrue(r["puede_resolver_google"]("champions"))


class FabrizioResumenTests(unittest.TestCase):
    def test_todos_con_resumen_propio_y_estado_real(self):
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        noticias = datos["noticias"]
        self.assertTrue(all(n.get("resumen_propio")
                            for n in noticias))
        self.assertTrue(all(len(n["resumen_propio"]) >= 60
                            for n in noticias))
        por_enlace = {n["enlace"]: n for n in noticias}
        zinchenko = por_enlace[
            "https://www.instagram.com/p/DhIqYxcRPOC/"]
        self.assertEqual(zinchenko["tipo_contenido"],
                         "mercado_oficial")
        cronica = por_enlace["https://www.instagram.com/p/DhJW-sdEXtD/"]
        self.assertEqual(cronica["tipo_contenido"],
                         "actualidad_romano")
        rumor = por_enlace["https://www.instagram.com/p/DhIHhw3kQqd/"]
        self.assertEqual(rumor["tipo_contenido"], "mercado_fichajes")
        # Sin fotos copiadas: las tarjetas enlazan al post.
        self.assertTrue(all(not n.get("imagen") for n in noticias))

    def test_portada_rumor_solo_en_rumores_y_mas_baloncesto(self):
        # Portada partida en HTML+CSS+JS (PR #254).
        index = ((RAIZ / "index.html").read_text(encoding="utf-8")
                       + (RAIZ / "portada.css").read_text(encoding="utf-8")
                       + (RAIZ / "portada.js").read_text(encoding="utf-8"))
        self.assertIn('n.tipo_contenido==="mercado_fichajes"){'
                      'const rumor', index)
        self.assertIn("esBaloncesto(n)||esNBA(n)||esACB(n)||"
                      "esEuroliga(n)", index)
        sw = (RAIZ / "sw.js").read_text(encoding="utf-8")
        version = int(re.search(r"pelota-caliente-v(\d+)",
                                sw).group(1))
        self.assertGreaterEqual(version, 75)


if __name__ == "__main__":
    unittest.main()
