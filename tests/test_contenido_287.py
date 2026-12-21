"""Contenido/datos tras PR #286 (2026-12-21 01:35 CET).

Medido en vivo (noticias.json 00:07 UTC): 100 noticias, 65
con resumen propio (70,7 % sobre las 92 resumibles: 3
directos, 2 enlaces indirectos, 2 páginas de datos y 1
vídeo/galería no lo son) y 92 con imagen. Baloncesto: NBA
7 (6 resúmenes, 7 fotos), ACB 16 (11 resúmenes, 15 fotos),
Euroliga 6/6. No se inventan resúmenes para maquillar.

Problemas reales corregidos en esta tanda:

- Fabrizio Romano sin revisar desde el 20 a las 18:05 CET
  (último post recogido 07:53): 9 posts nuevos del 20
  (Cristiano asiste, United colista en Navidad x2 ángulos,
  Bruno Fernandes, Pochettino, cumpleaños de Mbappé,
  Nápoles-Atalanta, Mbappé 25/25 y Mourinho/Vinícius)
  recogidos con resumen propio en español y enlace.
- Mismo hecho x2 en el top-100: declaración entrecomillada
  del mismo protagonista (Mourinho «mano negra» SPORT sin
  foto ni resumen + MD; Sekulic «situación complicada»
  MARCA + MD) y hazaña/lesión con la cifra o el parte solo
  en el resumen (Flagg 48 x2; rotura de cruzado de Ajay
  Mitchell en los Thunder x2).
- Estado-fecha: 81 partidos de datos_marcadores.json
  (45 Segunda RFEF, 21 Primera RFEF, 11 Segunda y 4
  Premier TIMED) y 4 de datos_proximos.json seguían
  SCHEDULED/TIMED con la hora pasada de madrugada y se
  pintaban «PRÓXIMO». Pasan a SIN_RESULTADO («POR
  CONFIRMAR») sin inventar marcador, en el generador y en
  el JSON publicado. El defecto Eredivisie de 119 partidos
  de la foto anterior ya no se reproduce (26 partidos,
  estados coherentes); la clase de defecto seguía viva en
  RFEF/Segunda/Premier.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_287
"""
import json
import pathlib
import sys
import unittest
from datetime import datetime, timedelta

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

from test_contenido_240 import cargar_recolector  # noqa: E402

FECHA = "2026-12-20T22:00:00+00:00"


def noticia(titulo, competicion, resumen=None, imagen=True):
    item = {"titulo": titulo, "competicion": competicion,
            "fecha": FECHA,
            "enlace": "https://ejemplo.es/" + str(abs(hash(titulo)))}
    if imagen:
        item["imagen"] = "https://ejemplo.es/foto.jpg"
    if resumen:
        item["resumen_propio"] = resumen
    return item


class CitaCompartidaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_mourinho_mano_negra_x2(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia('Mourinho: "Perdimos puntos por la mano negra"',
                    "general", imagen=False),
            noticia('Mourinho denuncia una "mano negra"', "laliga",
                    resumen="Mourinho calificó de mano negra los "
                            "puntos perdidos por su equipo."),
        ])
        self.assertEqual((len(salida), descartadas), (1, 1))
        self.assertTrue(salida[0].get("resumen_propio"))

    def test_sekulic_situacion_complicada_x2(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia('Sekulic, impotente: "Atravesamos una '
                    'situación complicada"', "acb",
                    resumen="Sekulic lamentó la mala racha tras "
                            "perder en Miribilla."),
            noticia('Sekulic, consciente del difícil momento del '
                    'Barça: "Es una situación complicada"', "acb",
                    resumen="Sekulic reconoció la situación "
                            "complicada del Barça."),
        ])
        self.assertEqual((len(salida), descartadas), (1, 1))

    def test_citas_distintas_del_mismo_entrenador_no_caen(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia('Mourinho: "Perdimos puntos por la mano negra"',
                    "laliga"),
            noticia('Mourinho: "Vinicius volverá cuando las cosas '
                    'aprieten"', "laliga"),
        ])
        self.assertEqual((len(salida), descartadas), (2, 0))


class HazanaEnResumenTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_flagg_48_x2(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("Flagg mete 48 puntazos y se despide de la "
                    "adolescencia a la altura de LeBron", "nba",
                    resumen="Cooper Flagg anotó 48 puntos y repartió "
                            "8 asistencias en la victoria de los "
                            "Mavericks sobre los Bulls."),
            noticia("Flagg es el futuro", "nba",
                    resumen="Cooper Flagg batió su récord de puntos "
                            "con 48 ante Chicago y se convirtió en "
                            "el máximo anotador adolescente."),
        ])
        self.assertEqual((len(salida), descartadas), (1, 1))

    def test_thunder_mitchell_x2(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("Los Thunder de Aday Mara, gafados", "nba",
                    resumen="Los Oklahoma City Thunder confirman que "
                            "Ajay Mitchell se rompió el ligamento "
                            "cruzado anterior de la rodilla izquierda "
                            "y se pierde el resto de la temporada."),
            noticia("La plaga de lesiones de los Thunder alcanza "
                    "dimensiones bíblicas", "nba",
                    resumen="El escolta Ajay Mitchell se rompe el "
                            "ligamento cruzado anterior y perderá el "
                            "resto de la temporada con los Thunder."),
        ])
        self.assertEqual((len(salida), descartadas), (1, 1))

    def test_lesiones_de_jugadores_distintos_no_caen(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("Los Thunder de Aday Mara, gafados", "nba",
                    resumen="Ajay Mitchell se rompió el ligamento "
                            "cruzado anterior y se pierde el resto "
                            "de la temporada con los Thunder."),
            noticia("Los Lakers pierden a su base titular", "nba",
                    resumen="Austin Reaves se rompió el ligamento "
                            "cruzado anterior y se pierde el resto "
                            "de la temporada con los Lakers."),
        ])
        self.assertEqual((len(salida), descartadas), (2, 0))


class EstadoFechaTests(unittest.TestCase):
    def test_json_publicados_sin_programados_pasados(self):
        for nombre in ("datos_marcadores.json",
                       "datos_proximos.json"):
            datos = json.loads((RAIZ / nombre).read_text(
                encoding="utf-8"))
            ref = datetime.fromisoformat(
                datos["ultima_actualizacion"])
            for partido in datos["partidos"]:
                if partido.get("estado") in ("SCHEDULED", "TIMED") \
                        and partido.get("goles_local") is None:
                    fecha = datetime.fromisoformat(
                        partido["fecha"].replace("Z", "+00:00"))
                    self.assertGreaterEqual(
                        fecha, ref - timedelta(hours=3),
                        f"{nombre}: {partido['local']} - "
                        f"{partido['visitante']} {partido['fecha']}")

    def test_generador_marca_sin_resultado(self):
        fuente = (RAIZ / "sincronizar_futbol.py").read_text(
            encoding="utf-8")
        self.assertIn('"SIN_RESULTADO"', fuente)
        self.assertIn("timedelta(hours=3)", fuente)


class FabrizioTests(unittest.TestCase):
    def test_fabrizio_al_dia_ordenado_con_resumen(self):
        datos = json.loads((RAIZ / "datos_fichajes.json").read_text(
            encoding="utf-8"))
        noticias = datos["noticias"]
        self.assertEqual(len(noticias), 24)
        fechas = [n["fecha"] for n in noticias]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        self.assertEqual(fechas[0], "2026-12-20T14:54:29+01:00")
        enlaces = [n["enlace"] for n in noticias]
        self.assertEqual(len(enlaces), len(set(enlaces)))
        for n in noticias:
            self.assertTrue(n.get("resumen_propio"), n["titulo"])
            self.assertTrue(
                n["enlace"].startswith("https://www.instagram.com/"))
        revisado = datetime.fromisoformat(
            datos["ultima_actualizacion"])
        self.assertGreaterEqual(
            revisado, datetime.fromisoformat(fechas[0]))


if __name__ == "__main__":
    unittest.main()
