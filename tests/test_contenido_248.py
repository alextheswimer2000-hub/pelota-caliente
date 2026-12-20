"""Contenido/datos tras PR #247 (2026-12-20 02:36 CET).

Medido en vivo (noticias.json 01:28 UTC): 100 noticias, 88 con
resumen propio y 95 con imagen; baloncesto NBA 7 (6 resúmenes),
ACB 14 (13), Euroliga 7/7, todo con foto. Fabrizio Romano sin
posts nuevos desde las 15:24 CET del 19 (comprobado en
Instagram @fabriziorom; ya estaba en datos_fichajes.json).
Problemas reales en ese top-100:

- Siete duplicados del mismo hecho que el dedup no cazaba:
  Lleida-Breogán 95-91 x2, Unicaja triples 115-98 x2 y
  Murcia-Burgos 104-80 x2 (crónica ACB con marcador contra
  ángulo sin marcador), hat-trick de Arnu x2, lesión de Mario
  Gila x2 (la copia SPORT sin resumen ni foto), Gregor Glas
  seguirá/continuará x2 y MVP de Chris Jones x2.
- Basura de corazón/política: «Bebé y boda…» en el cupo NBA
  y silbidos a Márquez / aplausos a Puigdemont en LaLiga.
- Seis pendientes sin resumen (derbi ACB, final Olé, Juve,
  Patri Guijarro, Iowa y vídeo Ferran) resumidos a mano tras
  contrastar la fuente, en resumenes_editoriales.json.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_248
"""
import json
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

import generar_resumenes_ia as gen  # noqa: E402
from test_contenido_240 import cargar_recolector  # noqa: E402

FECHA = "2026-12-19T22:00:00+00:00"


def noticia(titulo, competicion, resumen=None, imagen=True):
    item = {"titulo": titulo, "competicion": competicion,
            "fecha": FECHA, "enlace": "https://ejemplo.es/" + titulo[:12]}
    if resumen:
        item["resumen_propio"] = resumen
    if imagen:
        item["imagen"] = "https://ejemplo.es/foto.jpg"
    return item


class DuplicadosMismoHechoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _descarta_una(self, a, b):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([a, b])
        self.assertEqual(descartadas, 1, (a["titulo"], b["titulo"]))
        self.assertEqual(len(salida), 1)

    def test_cronicas_acb_mismo_marcador(self):
        self._descarta_una(
            noticia("El iLERNA Lleida toma aire y cree en la permanencia",
                    "acb",
                    'El iLerna Lleida venció al Río Breogán (95-91) y amplió sus opciones de permanencia, mientras que los gallegos se alejan de la Copa del Rey tras perder por tercera jornada consecutiva.'),
            noticia("Baño de ilusión ilerdense a costa del Río Breogán (95-91)",
                    "acb",
                    "El iLERNA Lleida venció al Río Breogán por 95-91 "
                    "gracias a un parcial de 32-17 en el tercer cuarto."))
        self._descarta_una(
            noticia("El Unicaja iguala el récord histórico de triples "
                    "en la Liga Endesa", "acb",
                    "El Unicaja igualó el récord histórico de triples "
                    "(24) tras vencer al Asisa Joventut por 115-98."),
            noticia("115-98: El festival de triples de Unicaja deja KO "
                    "a la Penya", "acb",
                    "El Unicaja arrolló al Joventut por 115-98 con 24 "
                    "triples, igualando la mejor marca histórica."))

    def test_hat_trick_y_lesion_con_propio(self):
        self._descarta_una(
            noticia("Arnu ‘Schwarzenegger’ hace añicos al Almería",
                    "general",
                    "El delantero del Valladolid, Adrián Arnu, marcó un "
                    "hat-trick en los primeros 17 minutos ante el Almería."),
            noticia("1-3: Un hat-trick de Arnu funde al Almería",
                    "general",
                    "El Valladolid derrotó al Almería gracias a un "
                    "hat-trick de Arnu en los primeros 18 minutos."))
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("¡Terribles noticias en Milan! Escalofriante lesión "
                    "de Mario Gila que le hace decir adiós a la temporada",
                    "seriea", imagen=False),
            noticia("Nico Paz silencia San Siro y lesión gravísima de "
                    "Mario Gila", "seriea",
                    "El Milan empató 1-1 con el Como y Mario Gila tuvo "
                    "que abandonar el campo por una lesión de rodilla.")])
        self.assertEqual(descartadas, 1)
        # Se queda la tarjeta con resumen y foto (AS), no la SPORT.
        self.assertIn("Nico Paz", salida[0]["titulo"])

    def test_continuidad_y_mvp(self):
        self._descarta_una(
            noticia("Gregor Glas seguirá en el FIATC Girona hasta final "
                    "de temporada", "acb"),
            noticia("El alero esloveno Gregor Glas continuará en el "
                    "FIATC Girona hasta final de temporada", "acb"))
        self._descarta_una(
            noticia("Chris Jones se lleva el MVP de la jornada 18 de "
                    "Euroliga", "euroliga"),
            noticia("Chris Jones: de quedarse sin anotar ante el Barça "
                    "a MVP de la 18ª jornada de la Euroliga", "euroliga"))

    def test_angulos_distintos_del_mismo_partido_no_caen(self):
        # Audio VAR, gesto con Flick y máscara de Joan García:
        # mismo partido y mismo marcador en el resumen, piezas
        # distintas. La vía título+resumen no debe fusionarlas.
        pool = [
            noticia("El gesto de Gerard Martín con Flick tras ser "
                    "expulsado", "laliga",
                    "Gerard Martín se disculpó con Flick tras ver la "
                    "roja directa en el Barcelona 3-0 Real Sociedad."),
            noticia("El audio de la expulsión a Gerard: \"Pega una "
                    "patada en la cara al defensor\"", "laliga",
                    "El VAR advirtió de juego brusco grave de Gerard "
                    "Martín en el Barcelona 3-0 Real Sociedad."),
            noticia("Joan García, KO por una fractura nasal", "laliga",
                    "Joan García abandonó el campo por una fractura "
                    "nasal en el Barcelona 3-0 Real Sociedad."),
            noticia("Eric Garcia: \"Creo que le tendré que dejar la "
                    "máscara a Joan\"", "laliga",
                    "Eric García bromeó con dejar la máscara a Joan "
                    "García tras el Barcelona 3-0 Real Sociedad."),
        ]
        salida, descartadas = self.r["deduplicar_casi_identicas"](pool)
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(salida), 4)


class BasuraFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_corazon_y_politica_de_grada_fuera(self):
        casos = [
            ("Bebé y boda para dos estrellas del baloncesto mundial",
             "https://www.marca.com/baloncesto/nba/2026/12/19/bebe.html"),
            ("El Spotify Camp Nou recibe a Márquez con silbidos y a "
             "Puigdemont, con aplausos",
             "https://as.com/futbol/primera/camp-nou-f202612-n/"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(
                self.r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertEqual(
                self.r["motivo_no_resumible"](enlace, titulo),
                "pagina_de_datos", titulo)
            self.assertEqual(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}),
                "pagina_de_datos", titulo)
        # Silbidos deportivos sin aplausos políticos sí entran.
        self.assertFalse(self.r["titulo_es_pagina_datos"](
            "El equipo se marcha entre silbidos tras perder en casa",
            "https://as.com/futbol/primera/silbidos-f202612-n/"))


class ResumenesEditorialesTests(unittest.TestCase):
    def test_seis_pendientes_con_resumen_propio(self):
        registro = json.loads(
            (RAIZ / "resumenes_editoriales.json").read_text(
                encoding="utf-8"))
        por_enlace = {item["enlace"]: item["resumen_propio"]
                      for item in registro["resumenes"]}
        esperados = [
            "https://www.mundodeportivo.com/baloncesto/acb/20261219/"
            "1004264953/derbi-aroma-copero.html",
            "https://www.ole.com.ar/futbol-primera/ultima-vez-final-"
            "futbol-argentino-goles-diferencia-river-belgrano-trofeo-"
            "campeones_0_jloMjtRBkf.html",
            "https://as.com/futbol/internacional/la-juve-compromete-"
            "la-roma-f202612-n/",
            "https://www.sport.es/es/noticias/barca/futbol-femenino/"
            "barca-patri-principio-acuerdo-renovacion-137667525",
            "https://espndeportes.espn.com/futbol-americano/ncaaf/nota/"
            "_/id/17659187/ncaa-college-football-cfp-iowa-derrota-"
            "tennessee-avanza",
            "https://www.beinsports.com/es-us/football/coupe-de-france/"
            "articles-video/ferran-torres-marca-en-cada-debut-con-el-"
            "psg-ligue-1-champions-copa-intercontinental-y-coupe-de-"
            "france-2026-12-20",
        ]
        for enlace in esperados:
            self.assertIn(enlace, por_enlace)
            self.assertTrue(80 <= len(por_enlace[enlace]) <= 450, enlace)


class MarcadoresFrescosTests(unittest.TestCase):
    def test_marcadores_al_dia_con_deportivos(self):
        # datos_marcadores.json se regenera desde
        # datos_deportivos.json con ventana_marcadores(): el
        # respaldo se habia quedado en 2026-12-19 22:20 UTC
        # mientras deportivos avanzaba a 2026-12-20 00:59 UTC.
        # Pendiente manual: el workflow sincronizar-futbol no
        # publica datos_marcadores.json (cp/git add sin el
        # archivo) y la integracion no puede tocar workflows
        # (403 al subirlo el 2026-12-20); hay que anadirlo a
        # mano para que no vuelva a quedarse viejo.
        marc = json.loads((RAIZ / "datos_marcadores.json").read_text(
            encoding="utf-8"))
        dep = json.loads((RAIZ / "datos_deportivos.json").read_text(
            encoding="utf-8"))
        self.assertEqual(marc["ultima_actualizacion"],
                         dep["ultima_actualizacion"])
        self.assertTrue(marc["partidos"])


if __name__ == "__main__":
    unittest.main()
