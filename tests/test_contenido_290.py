"""Contenido/datos tras PR #289 (2026-12-21).

Medido en vivo al empezar (noticias.json 14:14 UTC): 100
noticias, 68 con resumen propio (71,6 % sobre resumibles) y 94
con imagen. Pendientes 32: AS 15 (http_fuente 403 al artículo
y a la AMP), Mundo Deportivo 6, SPORT 3. Mundo Deportivo
38/100 y AS 25/100. Vídeos (/videos/ AS, /video/ OneFootball)
y enlaces Google News sin resolver entraban como
tipo_contenido=noticia. Marcadores: 77 SIN_RESULTADO (76 de la
jornada del 2026-12-20 con la fuente BDFutbol congelada desde
el 18 por cuota RapidAPI, y 1 fantasma del 2026-12-13).
Fabrizio: 11 de 24 posts con más de 48 h seguían pintándose.
Clasificaciones: 11 competiciones declaradas consultadas y
solo 9 con tabla (CL/WC nunca se consultan para tabla).

Correcciones sin inventar: resumen desde la descripción RSS
ya leída solo cuando el artículo bloquea (403/sin texto) y
con los mismos validadores; topes AS sin resumen y por medio;
tipo_contenido honesto; titular inglés de ESPN fuera;
SIN_RESULTADO caduca a los 7 días en la ventana; Fabrizio
caduca a las 48 h al pintarse; clasificaciones declara solo
las ligas consultadas para tabla.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_290
"""
import json
import os
import pathlib
import sys
import unittest
from datetime import datetime, timedelta, timezone

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

os.environ.setdefault("FOOTBALL_DATA_TOKEN", "dummy-test")

import generar_resumenes_ia as gen  # noqa: E402
import sincronizar_futbol as sinc  # noqa: E402
from test_contenido_240 import cargar_recolector  # noqa: E402

FECHA = "2026-12-21T12:00:00+00:00"


def noticia(medio, i, resumen=True):
    item = {"titulo": f"Noticia {medio} {i}", "medio": medio,
            "fecha": FECHA, "competicion": "general",
            "deporte": "futbol",
            "enlace": f"https://{medio.lower().replace(' ', '')}.es/{i}",
            "imagen": "https://ejemplo.es/foto.jpg"}
    if resumen:
        item["resumen_propio"] = "Resumen propio ya generado."
    return item


class TipoContenidoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_video_e_indirecto_no_son_noticia(self):
        tipo = self.r["tipo_contenido_noticia"]
        self.assertEqual(tipo(
            "https://as.com/futbol/videos/los-8-de-diomande/", "x"),
            "video")
        self.assertEqual(tipo(
            "https://onefootball.com/es/video/el-united-44001820", "x"),
            "video")
        self.assertEqual(tipo(
            "https://news.google.com/rss/articles/CBMi", "x"),
            "enlace_indirecto")
        self.assertEqual(tipo(
            "https://www.mundodeportivo.com/futbol/20261221/x.html", "x"),
            "noticia")
        self.assertEqual(tipo(
            "https://as.com/futbol/videos/x/", "x", es_fichajes=True),
            "mercado_fichajes")

    def test_titular_ingles_espn_google_fuera(self):
        ingles = self.r["titular_probablemente_ingles"]
        self.assertTrue(ingles(
            "Mourinho defends Vini Jr. benching decision",
            "https://news.google.com/rss/articles/CBMi"))
        self.assertFalse(ingles(
            "Mourinho defiende la suplencia de Vinicius",
            "https://as.com/futbol/primera/x-f202612-n/"))


class TopesSeleccionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_tope_medio_y_as_sin_resumen(self):
        pool = ([noticia("Mundo Deportivo", i) for i in range(40)]
                + [noticia("AS", i, resumen=False) for i in range(20)]
                + [noticia("Olé", i) for i in range(40)]
                + [noticia("MARCA", i) for i in range(40)]
                + [noticia("SPORT", i) for i in range(40)])
        # Enlaces AS reales para que cuente el host bloqueado.
        for i, n in enumerate(pool[40:60]):
            n["enlace"] = f"https://as.com/futbol/primera/x{i}-f202612-n/"
        salida = self.r["seleccionar_top_noticias"](pool)
        self.assertEqual(len(salida), 100)
        md = sum(1 for n in salida if n["medio"] == "Mundo Deportivo")
        as_sin = sum(1 for n in salida
                     if n["medio"] == "AS" and not n.get("resumen_propio"))
        self.assertLessEqual(md, 30)
        self.assertLessEqual(as_sin, 6)


class OrdenRellenoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_apartadas_frescas_no_saltan_sobre_resto_con_foto(self):
        # Frescas: 30 MD (tope) + 10 SPORT indirecto sin foto.
        # Resto 24-48 h: 70 resumibles con foto de otros medios.
        # La forzada de apartadas no debe meter SPORT sin foto
        # por encima de su tope habiendo resto con foto.
        frescas = [noticia("Mundo Deportivo", i) for i in range(35)]
        sport = []
        for i in range(10):
            n = noticia("SPORT", i, resumen=False)
            n["enlace"] = ("https://news.google.com/rss/articles/"
                           f"CBMi{i}")
            del n["imagen"]
            sport.append(n)
        resto = []
        for medio in ("Olé", "MARCA", "ACB"):
            for i in range(30):
                n = noticia(medio, i)
                n["fecha"] = "2026-12-20T00:00:00+00:00"
                resto.append(n)
        salida = self.r["seleccionar_top_noticias"](
            frescas + sport + resto)
        self.assertEqual(len(salida), 100)
        sport_sin_foto = sum(
            1 for n in salida
            if n["medio"] == "SPORT" and not n.get("imagen"))
        self.assertLessEqual(sport_sin_foto, 3)
        self.assertGreaterEqual(
            sum(1 for n in salida if n.get("imagen")), 97)


class DescripcionRssTests(unittest.TestCase):
    def test_descripcion_con_hechos_vale(self):
        descripcion = (
            "El entrenador confirmó en rueda de prensa que el "
            "delantero se perderá el próximo partido de liga por "
            "unas molestias musculares y que su sustituto será el "
            "canterano que ya debutó la semana pasada con gol.")
        self.assertEqual(
            gen.descripcion_rss_valida(
                descripcion, "Baja confirmada para el domingo"),
            descripcion)

    def test_descripcion_que_repite_titular_no_vale(self):
        self.assertEqual(gen.descripcion_rss_valida(
            "Mourinho defiende la suplencia de Vinicius - AS",
            "Mourinho defiende la suplencia de Vinicius"), "")
        self.assertEqual(gen.descripcion_rss_valida(
            "Texto corto.", "Titular"), "")

    def test_via_lectura_y_marca_de_origen(self):
        self.assertGreaterEqual(gen.VIA_LECTURA, 5)
        fuente = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        self.assertIn('"fuente_texto": fuente_texto', fuente)
        self.assertIn("descripciones_rss.json", fuente)
        recolector = (RAIZ / "actualizar_noticias.py").read_text(
            encoding="utf-8")
        # La descripción interna no se publica en noticias.json.
        self.assertIn('noticia.pop("_descripcion_rss", "")', recolector)


class SinResultadoTests(unittest.TestCase):
    def test_caduca_a_los_7_dias_y_reciente_se_queda(self):
        ahora = datetime(2026, 12, 21, 15, 0, tzinfo=timezone.utc)

        def partido(id_, dias):
            return {"id": id_, "competicion": "Primera Federación",
                    "fecha": (ahora - timedelta(days=dias)).isoformat(),
                    "estado": "SCHEDULED", "local": "A",
                    "visitante": "B", "escudo_local": None,
                    "escudo_visitante": None, "goles_local": None,
                    "goles_visitante": None, "jornada": 16,
                    "estadio": "", "fuente": "BDFutbol"}

        salida = sinc.ventana_marcadores(
            [], [partido("viejo", 8), partido("reciente", 1)], ahora)
        self.assertEqual([p["id"] for p in salida], ["reciente"])
        self.assertEqual(salida[0]["estado"], "SIN_RESULTADO")

    def test_json_sin_fantasmas_de_mas_de_7_dias(self):
        datos = json.loads((RAIZ / "datos_marcadores.json").read_text(
            encoding="utf-8"))
        ref = datetime.fromisoformat(datos["ultima_actualizacion"])
        for partido in datos["partidos"]:
            if partido.get("estado") == "SIN_RESULTADO":
                fecha = datetime.fromisoformat(
                    partido["fecha"].replace("Z", "+00:00"))
                self.assertGreaterEqual(fecha, ref - timedelta(days=7),
                                        partido["local"])


class FabrizioYClasificacionesTests(unittest.TestCase):
    def test_fabrizio_caduca_48h_al_pintarse(self):
        for nombre in ("portada.js", "estadisticas.js"):
            fuente = (RAIZ / nombre).read_text(encoding="utf-8")
            self.assertIn("48*60*60*1000", fuente, nombre)
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        self.assertTrue(all(n.get("resumen_propio")
                            for n in datos["noticias"]))

    def test_clasificaciones_solo_ligas_consultadas(self):
        datos = json.loads(
            (RAIZ / "datos_clasificaciones.json").read_text(
                encoding="utf-8"))
        con_tabla = {f["codigo_competicion"]
                     for f in datos["clasificaciones"]}
        self.assertEqual(set(datos["competiciones_consultadas"]),
                         con_tabla)
        self.assertNotIn("CL", datos["competiciones_consultadas"])
        self.assertNotIn("WC", datos["competiciones_consultadas"])


if __name__ == "__main__":
    unittest.main()
