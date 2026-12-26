"""Contenido/datos: YouTube en inglés, miniatura real, dedup por
hecho y caducidad 48 h (2026-12-20).

Medido en vivo (noticias.json 11:13 UTC): 100 noticias, 76 con
resumen propio y 93 con imagen. Problemas reales:

- Vídeos de Fabrizio Romano (YouTube, en inglés) pasaban el
  filtro con 2 aciertos («RIO BOMBA TRUTH! ... LEAVING IN
  2027!») y su «imagen» era el reproductor youtube.com/v/<id>
  (media_content, ancho 640), que ganaba a la miniatura real
  de i.ytimg.com (480) al ordenar por ancho: miniatura inválida.
- Duplicados del mismo hecho: Scariolo-Hapoel x4, sanción a
  los Bucks x3, Flagg 48 puntos x2 y «horario y dónde ver»
  del mismo partido ACB x2.
- Piezas de 56-84 h (beIN Ligue 1/Champions/Bundesliga del
  16-18) rellenando cupos: caducidad pasa de 30 días/7/4 a 48 h.
- Resumen de Cancelo contradictorio: decía «anotó un doblete
  que selló el 3-0»; contrastado (Flashscore/Estadio
  Deportivo/AS): doblete de Raphinha y gol de Cancelo.

Sin red ni secretos.
Uso: python3 -m unittest tests.test_contenido_youtube_caducidad
"""
import json
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

from test_contenido_240 import cargar_recolector  # noqa: E402

FECHA = "2026-12-20T09:00:00+00:00"
YT = "https://www.youtube.com/watch?v=xfyy96Fe8Tg"


def noticia(titulo, competicion, resumen=None, imagen=True):
    item = {"titulo": titulo, "competicion": competicion,
            "fecha": FECHA, "enlace": "https://ejemplo.es/" + titulo[:12]}
    if resumen:
        item["resumen_propio"] = resumen
    if imagen:
        item["imagen"] = "https://ejemplo.es/foto.jpg"
    return item


class YoutubeInglesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_romano_en_ingles_fuera(self):
        casos = [
            "🚨💣 RIO BOMBA TRUTH! RICHARLISON & RAUM BIDS! THAT "
            "UNITED DREAM?! LEAVING IN 2027! GIGIO & KOFANE…",
            "🚨💣 LEAVING MANCHESTER! UNITED AND MATETA! NO TO "
            "ANOTHER SIGNING! QUANSAH & ENRICK TRUTH! VITINHA BID",
            "🚨💣 UNHAPPY! BARÇA-MAN UNITED SWAP DEAL TRUTH! "
            "OSIMHEN DECISION! TRESOLDI, ENDRICK DONNARUMMA…",
            "😳🚨 𝐂𝐑𝐀𝐙𝐘 𝐒𝐂𝐄𝐍𝐄𝐒 𝐈𝐍 𝐌𝐔𝐍𝐈𝐂𝐇! A man wearing "
            "climbed a pylon: LET ME MEET KIMMICH",
        ]
        for titulo in casos:
            self.assertTrue(
                self.r["titular_probablemente_ingles"](titulo, YT),
                titulo)

    def test_jijantes_en_espanol_dentro(self):
        casos = [
            "¡ESTE BARÇA ILUSIONA! Exhibición con diez para "
            "cerrar el 2026 por todo lo alto",
            "HANSI FLICK ENAMORADO DE ESTE EQUIPO. POST BARÇA "
            "3-0 REAL SOCIEDAD",
            "ERIC GARCIA: \"EL AÑO PASADO CONCEDÍAMOS MÁS Y NOS "
            "MARCABAN PRONTO\" | POST BARÇA 3-0 REAL SOCIEDAD",
            "PEDRI Y ESPART CON EL GRUPO. HAALAND ILUSIONA AL "
            "BARCELONISMO",
        ]
        for titulo in casos:
            self.assertFalse(
                self.r["titular_probablemente_ingles"](titulo, YT),
                titulo)


class MiniaturaRealTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_media_content_reproductor_no_es_imagen(self):
        entrada = {
            "media_content": [{
                "url": "https://www.youtube.com/v/xfyy96Fe8Tg"
                       "?version=3",
                "type": "application/x-shockwave-flash",
                "width": "640", "height": "390"}],
            "media_thumbnail": [{
                "url": "https://i1.ytimg.com/vi/xfyy96Fe8Tg/"
                       "hqdefault.jpg",
                "width": "480", "height": "360"}],
        }
        self.assertEqual(
            self.r["extraer_imagen"](entrada, YT, YT),
            "https://i1.ytimg.com/vi/xfyy96Fe8Tg/hqdefault.jpg")
        self.assertIsNone(self.r["url_imagen_valida"](
            "https://www.youtube.com/v/xfyy96Fe8Tg?version=3"))
        self.assertIsNone(self.r["url_imagen_valida"](YT))

    def test_miniatura_derivada_del_enlace(self):
        self.assertEqual(
            self.r["extraer_imagen"]({}, YT, YT),
            "https://i.ytimg.com/vi/xfyy96Fe8Tg/hqdefault.jpg")
        shorts = "https://www.youtube.com/shorts/WN8X_htHME8"
        self.assertEqual(
            self.r["extraer_imagen"]({}, shorts, shorts),
            "https://i.ytimg.com/vi/WN8X_htHME8/hqdefault.jpg")


class DuplicadosMismoHechoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _queda_una(self, pool):
        salida, descartadas = self.r["deduplicar_casi_identicas"](pool)
        self.assertEqual(len(salida), 1, [n["titulo"] for n in pool])
        self.assertEqual(descartadas, len(pool) - 1)

    def test_scariolo_hapoel_x4(self):
        self._queda_una([
            noticia("El Hapoel Tel Aviv anuncia oficialmente la "
                    "llegada de Sergio Scariolo", "euroliga",
                    "El Hapoel Tel Aviv ha oficializado la "
                    "contratación de Sergio Scariolo hasta 2030."),
            noticia("Oficial: Scariolo ficha por el Hapoel",
                    "euroliga",
                    "Sergio Scariolo firma por el Hapoel Tel Aviv "
                    "hasta 2030."),
            noticia("Scariolo regresa a los banquillos", "euroliga",
                    "El Hapoel Tel Aviv ha fichado a Sergio "
                    "Scariolo hasta 2030."),
            noticia("Scariolo, hasta 2030 en el Hapoel", "euroliga",
                    "El entrenador Sergio Scariolo firmará hasta "
                    "2030 con el Hapoel Tel Aviv."),
        ])

    def test_sancion_bucks_x3(self):
        self._queda_una([
            noticia("Otro escándalo en la NBA deja a los Bucks "
                    "sin un futuro que ya era complicado", "nba"),
            noticia("El escándalo de Trent y los Bucks acaba con "
                    "sanción de la NBA", "nba",
                    "La NBA sanciona a los Bucks por sobrepasar "
                    "el tope salarial con Gary Trent."),
            noticia("La NBA impone un severo castigo a los "
                    "Milwaukee Bucks por saltarse las normas", "nba",
                    "La NBA ha sancionado a los Milwaukee Bucks "
                    "por el contrato de Gary Trent Jr."),
        ])

    def test_flagg_48_puntos(self):
        self._queda_una([
            noticia("Flagg mete 48 puntazos y se despide de la "
                    "adolescencia a la altura de LeBron", "nba",
                    "Cooper Flagg anotó 48 puntos ante los Bulls."),
            noticia("Los Lakers ganan sin Doncic y Cooper Flagg "
                    "sigue a lo suyo y anota 48 puntos a los Bulls",
                    "nba",
                    "Los Lakers vencieron a los Nuggets sin Doncic "
                    "y Cooper Flagg anotó 48 puntos."),
        ])
        # Ángulo sin la cifra: se queda.
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("Flagg mete 48 puntazos y se despide de la "
                    "adolescencia a la altura de LeBron", "nba"),
            noticia("Flagg es el futuro", "nba")])
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(salida), 2)

    def test_horario_donde_ver_mismo_partido(self):
        salida, descartadas = self.r["deduplicar_directos"]([
            noticia("Casademont Zaragoza - Real Madrid: horario "
                    "y dónde ver hoy en TV el partido de la Liga "
                    "Endesa", "acb"),
            noticia("Zaragoza - Real Madrid: horario, TV y dónde "
                    "ver la ACB 2026-27", "acb"),
            noticia("Surne Bilbao - Barcelona: horario y dónde "
                    "ver hoy en TV el partido de la Liga Endesa",
                    "acb"),
        ])
        self.assertEqual(descartadas, 1)
        self.assertEqual(len(salida), 2)

    def test_sanciones_distintas_no_caen(self):
        # UEFA (Europa League) y DNCG (Ligue 1) sobre el Marsella
        # son sanciones distintas: manda la guarda de competición.
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("La UEFA sanciona al Marsella: jugará sin "
                    "público el resto de la Europa League",
                    "europa-league"),
            noticia("Ligue 1: Olympique de Marsella y Lyon reciben "
                    "sanciones de la DNCG", "ligue1")])
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(salida), 2)


class Caducidad48hTests(unittest.TestCase):
    def test_cortes_de_48_horas(self):
        fuente = (RAIZ / "actualizar_noticias.py").read_text(
            encoding="utf-8")
        self.assertIn("limite_antiguedad = ahora - timedelta(hours=48)",
                      fuente)
        self.assertIn("_td(hours=48)", fuente)
        self.assertNotIn("timedelta(days=30)", fuente)
        self.assertIn('"caducadas_48h_descartadas"', fuente)


class RellenoFrescuraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_apartada_fresca_antes_que_directa_vieja(self):
        # 4 SPORT sin foto de hoy (tope 3) y una directa de
        # hace 36 h con foto y resumen: desde el 2026-12-26 el
        # cuarto hueco es para la crónica completa, no para la
        # cuarta SPORT sin foto ni resumen (5/100 pese al tope
        # hundían la cobertura a 78 resúmenes y 90 fotos).
        def item(titulo, fecha, enlace, imagen=False):
            n = {"titulo": titulo, "competicion": "laliga",
                 "deporte": "futbol", "medio": "SPORT",
                 "fecha": fecha, "enlace": enlace}
            if imagen:
                n["imagen"] = "https://ejemplo.es/foto.jpg"
                n["resumen_propio"] = "Resumen propio de ejemplo."
            return n
        pool = [
            item("Noticia fresca uno del Barça",
                 "2026-12-20T11:00:00+00:00",
                 "https://www.sport.es/es/noticias/1"),
            item("Noticia fresca dos del Barça",
                 "2026-12-20T10:00:00+00:00",
                 "https://www.sport.es/es/noticias/2"),
            item("Noticia fresca tres del Barça",
                 "2026-12-20T09:00:00+00:00",
                 "https://www.sport.es/es/noticias/3"),
            item("Noticia fresca cuatro del Barça",
                 "2026-12-20T08:00:00+00:00",
                 "https://www.sport.es/es/noticias/4"),
            item("Crónica vieja con foto y resumen",
                 "2026-12-18T23:00:00+00:00",
                 "https://www.mundodeportivo.com/futbol/vieja.html",
                 imagen=True),
        ]
        salida = self.r["seleccionar_top_noticias"](pool, limite=4)
        titulos = [n["titulo"] for n in salida]
        self.assertNotIn("Noticia fresca cuatro del Barça", titulos)
        self.assertIn("Crónica vieja con foto y resumen", titulos)

    def test_espn_transfer_rumors_fuera(self):
        self.assertTrue(self.r["titular_probablemente_ingles"](
            "Transfer rumors, news: Real Madrid eye Liverpool's "
            "Szoboszlai", "https://www.espn.com/soccer/story/1"))


class CanceloTests(unittest.TestCase):
    def test_resumen_cancelo_contrastado(self):
        registro = json.loads(
            (RAIZ / "resumenes_editoriales.json").read_text(
                encoding="utf-8"))
        por_enlace = {item["enlace"]: item["resumen_propio"]
                      for item in registro["resumenes"]}
        enlace = ("https://www.mundodeportivo.com/futbol/fc-barcelona/"
                  "20261219/1004265131/cancelo-gradua-ajuste-cuentas.html")
        if enlace not in por_enlace:
            # El resumen caduco y la poda lo retiro (2026-12-26):
            # el test valida el contenido mientras conste, no exige
            # que un dato vivo dure para siempre.
            self.skipTest("resumen de Cancelo ya caducado/podado")
        resumen = por_enlace[enlace]
        self.assertIn("doblete de Raphinha", resumen)
        self.assertIn("gesto de las gafas", resumen)
        self.assertNotIn("anotó un doblete", resumen)
        self.assertTrue(80 <= len(resumen) <= 450)


if __name__ == "__main__":
    unittest.main()
