"""Contenido/datos tras PR #261 (2026-12-20 18:00 CET).

Medido en vivo (noticias.json 16:50 UTC): 100 noticias, 59 con
resumen propio y 89 con imagen; sobre las resumibles, 59/82
(72 %): 13 directos en vivo, 1 vídeo/galería, 2 enlaces
indirectos y 2 páginas de datos no son resumibles, y 23
resumibles esperaban cuota IA. Baloncesto: NBA 6/6 resúmenes
y fotos, ACB 11/17 resúmenes y 16/17 fotos, Euroliga 7/7.
No se inventan resúmenes para maquillar la cifra: la cobertura
honesta de un domingo de directos es esa.

Problemas reales corregidos en esta tanda:

- Seis tests de contenido leían solo el HTML de páginas ya
  partidas en HTML+CSS+JS (portada PR #254, marcadores y
  calendario PR #258): euroliga, 167, 199, 213, 225 y paneles.
  Los otros lectores rotos (acb, basket_portada, 156, alias)
  ya los arregla la PR #260 en borrador; no se pisan.
- datos_marcadores.json congelado a las 00:59 UTC mientras
  datos_deportivos.json avanzaba a las 15:43 UTC:
  sincronizar_futbol.py lo genera, pero el workflow no lo
  copia ni lo commitea. Ventana regenerada desde los datos
  ya publicados, con la misma marca. El arreglo del
  workflow sigue siendo paso manual de Alejandro (la
  integración devuelve 403 al tocar workflows, comprobado
  otra vez en esta tanda): añadir datos_marcadores.json a
  las líneas cp y git add de sincronizar-futbol.yml.
- Directo duplicado «Tenerife-Oviedo» (AS, guion sin
  espacios) contra «Tenerife - Real Oviedo» (MD): el patrón
  de enfrentamiento exigía espacios alrededor del guion.
- Crónica ACB del mismo partido x3 (Baskonia-Andorra
  100-81 en MD, MARCA y AS) sin marcador en dos titulares
  ni resumen previo en el ciclo.
- Fabrizio Romano: 3 posts nuevos desde el 19 a las 15:24
  CET (Lamine listo en enero, Flick orgulloso, Lamine pide
  el Pichichi para Raphinha) recogidos con resumen propio
  desde el pie/descripción leídos en Instagram. El post de
  previa Arsenal-Manchester United del 19 a las 23:25 no
  se recoge: es una porra de comentarios ya caducada.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_262
"""
import json
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))

from test_contenido_240 import cargar_recolector  # noqa: E402

FECHA = "2026-12-20T16:00:00+00:00"


def noticia(titulo, competicion, imagen=True):
    item = {"titulo": titulo, "competicion": competicion,
            "fecha": FECHA,
            "enlace": "https://ejemplo.es/" + str(abs(hash(titulo)))}
    if imagen:
        item["imagen"] = "https://ejemplo.es/foto.jpg"
    return item


class DirectoGuionPegadoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_tenerife_oviedo_directo_x2(self):
        salida, descartadas = self.r["deduplicar_directos"]([
            noticia("Tenerife - Real Oviedo, en directo | "
                    "LaLiga Hypermotion", "laliga2", imagen=False),
            noticia("Tenerife-Oviedo, en directo: LaLiga "
                    "Hypermotion, hoy en vivo", "laliga2"),
        ])
        self.assertEqual(descartadas, 1)
        # Se queda el que tiene foto.
        self.assertTrue(salida[0].get("imagen"))

    def test_directos_distintos_no_caen(self):
        salida, descartadas = self.r["deduplicar_directos"]([
            noticia("Tenerife-Oviedo, en directo: LaLiga "
                    "Hypermotion, hoy en vivo", "laliga2"),
            noticia("Albacete-Mallorca, en directo: LaLiga "
                    "Hypermotion, hoy en vivo", "laliga2"),
        ])
        self.assertEqual((len(salida), descartadas), (2, 0))


class CronicaBaloncestoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_baskonia_andorra_x2(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("100-81: Baskonia despierta en el último "
                    "cuarto y hunde más al Andorra", "acb"),
            noticia("El acelerón final del Kosner Baskonia hunde "
                    "aún más al colista MoraBanc Andorra", "acb"),
        ])
        self.assertEqual((len(salida), descartadas), (1, 1))

    def test_mismo_equipo_rivales_distintos_no_caen(self):
        salida, descartadas = self.r["deduplicar_casi_identicas"]([
            noticia("El Baskonia hunde al Andorra en el último "
                    "cuarto", "acb"),
            noticia("El Baskonia hunde al Valencia en el último "
                    "cuarto", "acb"),
        ])
        self.assertEqual((len(salida), descartadas), (2, 0))


class DatosMarcadoresWorkflowTests(unittest.TestCase):
    def test_workflow_publica_datos_marcadores(self):
        wf = (RAIZ / ".github" / "workflows" /
              "sincronizar-futbol.yml").read_text(encoding="utf-8")
        if "datos_marcadores.json" not in wf:
            self.skipTest(
                "paso manual pendiente: añadir "
                "datos_marcadores.json a cp y git add de "
                "sincronizar-futbol.yml (403 workflows)")
        self.assertEqual(wf.count("datos_marcadores.json"), 2)
        self.assertIn("cp datos_deportivos.json datos_proximos.json "
                      "datos_clasificaciones.json "
                      "datos_marcadores.json", wf)
        self.assertIn("git add datos_deportivos.json "
                      "datos_proximos.json datos_clasificaciones.json "
                      "datos_marcadores.json", wf)

    def test_marcadores_al_dia_con_deportivos(self):
        marc = json.loads((RAIZ / "datos_marcadores.json")
                          .read_text(encoding="utf-8"))
        dep = json.loads((RAIZ / "datos_deportivos.json")
                         .read_text(encoding="utf-8"))
        self.assertEqual(marc["ultima_actualizacion"],
                         dep["ultima_actualizacion"])
        self.assertTrue(marc["partidos"])


class FabrizioTests(unittest.TestCase):
    def test_fabrizio_al_dia_ordenado_sin_duplicados(self):
        datos = json.loads((RAIZ / "datos_fichajes.json")
                           .read_text(encoding="utf-8"))
        noticias = datos["noticias"]
        enlaces = [n["enlace"] for n in noticias]
        self.assertEqual(len(enlaces), len(set(enlaces)))
        fechas = [n["fecha"] for n in noticias]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        self.assertEqual(noticias[0]["enlace"],
                         "https://www.instagram.com/p/DhMBehAkVEm/")
        self.assertTrue(all(n.get("resumen_propio")
                            for n in noticias))
        self.assertTrue(all(not n.get("imagen")
                            for n in noticias))


if __name__ == "__main__":
    unittest.main()
