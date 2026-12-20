"""Contenido/datos tras PR #229 (2026-12-20 01:17 CET).

Medido en vivo (noticias.json 2026-12-20 00:05 UTC): 90/100
resúmenes propios y 92/100 imágenes; NBA 7 (6 con resumen, el
directo sin él), ACB 10/10 y Euroliga 6/6 en resumen y foto;
Champions 3/3 y Ligue 1 3/3. Pero el panel Bundesliga salía
0/3 en foto (2 de fcbayern.com, que no declara og:image aunque
lleva fotos en el cuerpo, y el minuto a minuto de ESPN), y el
top-100 traía «Portada MD Gipuzkoa 20 de diciembre» (portada
impresa como noticia, sin resumen), «Clasificación: El Madrid
se mantiene a ocho puntos...» (Eurosport, sin foto ni resumen,
mal clasificada en Europa League) y «Estadísticas de tiros de
esquina y tarjetas de Apollon 2015/16» (dongqiudi /stats/).
Fabrizio Romano tenía un post nuevo sin recoger (récord del
Barça, 12 victorias seguidas, 2026-12-19 15:24).

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_230
"""
import json
import pathlib
import re
import sys
import types
import unittest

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
    sys.modules.setdefault("urllib3.util",
                           types.ModuleType("urllib3.util"))
    fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
    corte = fuente.index("# Conservamos el último estado")
    inicio = fuente.index("FUENTES = [")
    espacio = {}
    exec(fuente[:fuente.index("SESION =")] + fuente[inicio:corte], espacio)
    return espacio


class FotoCuerpoTests(unittest.TestCase):
    def _extraer(self, html):
        parser = gen.ExtractorArticulo()
        parser.feed(html)
        return parser

    def test_foto_del_cuerpo_sin_og_image(self):
        # fcbayern.com: sin og:image, fotos <img> en el artículo.
        parser = self._extraer(
            "<html><head><title>Análisis</title></head><body>"
            "<header><img src='https://img.example/logo-bayern.png' "
            "width='200'></header>"
            "<main><article><p>Crónica del partido.</p>"
            "<figure><img src='https://img.fcbayern.com/foto.jpg' "
            "alt='Luis Díaz celebra el gol'></figure>"
            "<img src='https://img.example/relacionada.jpg' "
            "width='320'></article></main></body></html>")
        self.assertEqual(parser.imagen, "")
        self.assertEqual(parser.imagen_cuerpo(),
                         "https://img.fcbayern.com/foto.jpg")

    def test_srcset_y_lazy_mandan_sobre_miniatura(self):
        parser = self._extraer(
            "<article>"
            "<img src='https://img.example/mini.jpg' width='120'>"
            "<img data-src='https://img.example/grande.jpg' "
            "srcset='https://img.example/mediana.jpg 640w, "
            "https://img.example/grande.jpg 1200w'>"
            "</article>")
        self.assertEqual(parser.imagen_cuerpo(),
                         "https://img.example/grande.jpg")

    def test_logos_avatares_y_svg_fuera(self):
        parser = self._extraer(
            "<article>"
            "<img src='https://img.example/avatar-autor.jpg' "
            "width='800'>"
            "<img src='https://img.example/escudo.svg' width='800'>"
            "<img class='author-photo' "
            "src='https://img.example/retrato.jpg' width='800'>"
            "</article>")
        self.assertEqual(parser.imagen_cuerpo(), "")

    def test_og_image_sigue_mandando_y_via_sube(self):
        parser = self._extraer(
            "<head><meta property='og:image' "
            "content='https://img.example/og.jpg'></head>"
            "<article><img src='https://img.example/cuerpo.jpg' "
            "width='1000'></article>")
        self.assertEqual(parser.imagen,
                         "https://img.example/og.jpg")
        # La vía 4 desbloquea los fallos de foto registrados con
        # la vía 3 (Bayern/Eurosport/ESPN sin foto pese a tenerla).
        self.assertGreaterEqual(gen.VIA_LECTURA, 4)
        fuente = (RAIZ / "generar_resumenes_ia.py").read_text(
            encoding="utf-8")
        self.assertIn("parser.imagen_cuerpo()", fuente)


class BasuraFueraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_portada_clasificacion_y_stats_fuera(self):
        r = self.r
        casos = [
            ("Portada MD Gipuzkoa 20 de diciembre",
             "https://www.mundodeportivo.com/futbol/real-sociedad/"
             "20261220/1004265149/portada-md-gipuzkoa-20-diciembre.html"),
            ("Clasificación: El Madrid se mantiene a ocho puntos "
             "del Barça y aleja al Atleti",
             "https://www.eurosport.es/futbol/la-liga/2026-2027/"
             "clasificacion-actualizada-hoy-lider_sto1/story.shtml"),
            ("Estadísticas de tiros de esquina y tarjetas de "
             "Apollon 2015/16",
             "https://m.dongqiudi.com/es/stats/corners/50000400-1870"),
        ]
        for titulo, enlace in casos:
            self.assertTrue(
                r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                             "pagina_de_datos", titulo)
            self.assertEqual(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}),
                "pagina_de_datos", titulo)

    def test_cronicas_legitimas_no_caen(self):
        r = self.r
        for titulo, enlace in [
            ("El Bayern gana 2-0 al Bremen y cierra el año líder",
             "https://fcbayern.com/es/noticias/2026/12/analisis-x"),
            ("El Madrid se mantiene a ocho puntos del Barça tras "
             "ganar en el Bernabéu",
             "https://as.com/futbol/primera/el-madrid-gana-n/"),
            ("La portada histórica de diciembre que celebró el "
             "título del Barça",
             "https://www.mundodeportivo.com/futbol/fc-barcelona/"
             "20261220/1/portada-historica.html"),
        ]:
            self.assertFalse(
                r["titulo_es_pagina_datos"](titulo, enlace), titulo)
            self.assertEqual(r["motivo_no_resumible"](enlace, titulo),
                             "", titulo)


class PanelBundesligaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_minuto_a_minuto_no_reserva_cupo(self):
        def noticia(titulo, enlace, **extra):
            n = {"titulo": titulo, "medio": "Medio",
                 "enlace": enlace,
                 "fecha": "2026-12-19T20:00:00+00:00",
                 "competicion": "bundesliga", "deporte": "futbol"}
            n.update(extra)
            return n
        pool = [
            noticia("Bundesliga: Así fue el minuto a minuto de "
                    "Bayern Munich vs. Werder Bremen",
                    "https://espndeportes.espn.com/futbol/alemania/"
                    "nota/_/id/17654166/en-vivo-bayern-bremen"),
            noticia("Análisis: FC Bayern vs. Werder Bremen",
                    "https://fcbayern.com/es/noticias/2026/12/x",
                    resumen_propio="Resumen propio de la crónica."),
            noticia("El Dortmund gana y se acerca al Bayern",
                    "https://www.beinsports.com/es-es/futbol/x",
                    imagen="https://img.example/x.jpg",
                    resumen_propio="Resumen propio de la crónica."),
            noticia("El Leipzig rescata un punto en casa",
                    "https://as.com/futbol/internacional/x-n/",
                    imagen="https://img.example/y.jpg"),
        ]
        sel = self.r["seleccionar_top_noticias"](pool, limite=3)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 3)
        self.assertNotIn(pool[0]["titulo"], titulos)


class FabrizioTests(unittest.TestCase):
    def test_record_barca_recogido_con_resumen_y_enlace(self):
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        noticias = datos["noticias"]
        self.assertTrue(all(n.get("resumen_propio")
                            for n in noticias))
        self.assertTrue(all(not n.get("imagen") for n in noticias))
        por_enlace = {n["enlace"]: n for n in noticias}
        record = por_enlace["https://www.instagram.com/p/DhJgFYeAHXg/"]
        self.assertEqual(record["tipo_contenido"], "actualidad_romano")
        self.assertEqual(record["fecha"], "2026-12-19T15:24:13+01:00")
        self.assertIn("12 victorias", record["resumen_propio"])
        fechas = [n["fecha"] for n in noticias]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        sw = (RAIZ / "sw.js").read_text(encoding="utf-8")
        version = int(re.search(r"pelota-caliente-v(\d+)",
                                sw).group(1))
        self.assertGreaterEqual(version, 80)


if __name__ == "__main__":
    unittest.main()
