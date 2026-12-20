"""Contenido/datos tras PR #155 (2026-12-19).

Medido en vivo 20:01 UTC: 54/100 resúmenes, 78/100 imágenes,
NBA 6/6, ACB 5/7 y 6/7, Euroliga 3/6 con 3 indirectos; SPORT
0/13 en ambas (403 también en AMP), galerías/horarios gastando
cuota IA, WC/EC con 404 en cada pasada de Football-Data y
datos_marcadores.json sin publicar por el workflow.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_156
"""
import json
import os
import pathlib
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
os.environ.setdefault("FOOTBALL_DATA_TOKEN", "test-token")

import generar_resumenes_ia as gen  # noqa: E402
import sincronizar_futbol as sinc  # noqa: E402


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


class MotivoGaleriaServicioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_galeria_y_servicio_en_ambos_espejos(self):
        casos = [
            ("Sevilla - Racing: las mejores fotos de la goleada",
             "video_o_galeria"),
            ("Valencia - Espanyol: las mejores imágenes del partidazo",
             "video_o_galeria"),
            ("A qué hora es el Barcelona - Real Sociedad: horario, "
             "dónde ver hoy en TV", "pagina_de_datos"),
            ("Logroño - Barcelona: horario y dónde ver el partido",
             "pagina_de_datos"),
            ("El Dortmund pierde los papeles y el liderato", ""),
        ]
        for titulo, esperado in casos:
            enlace = "https://medio.example/noticia"
            self.assertEqual(
                self.r["motivo_no_resumible"](enlace, titulo), esperado,
                titulo)
            self.assertEqual(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}), esperado, titulo)


class SeleccionHostBloqueadoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _noticia(self, i, host, **extra):
        n = {"titulo": f"n{i}", "medio": "M",
             "enlace": f"https://{host}/noticia-{i}",
             "fecha": "2026-12-19T18:00:00+00:00",
             "competicion": "laliga", "deporte": "futbol"}
        n.update(extra)
        return n

    def test_tope_sport_libera_huecos(self):
        ns = [self._noticia(i, "www.sport.es") for i in range(13)]
        ns += [self._noticia(100 + i, "www.marca.com") for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=15)
        sport = [n for n in sel if "sport.es" in n["enlace"]]
        self.assertEqual(len(sel), 15)
        # Tope bajado de 8 a 5 tras #161: SPORT seguía ocupando
        # 8/100 sin resumen ni foto (403 también en AMP).
        self.assertEqual(len(sport), 5)

    def test_sin_candidatas_rellena_con_apartadas(self):
        ns = [self._noticia(i, "www.sport.es") for i in range(13)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=10)
        self.assertEqual(len(sel), 10)

    def test_con_foto_no_cuenta_para_el_tope(self):
        ns = [self._noticia(i, "www.sport.es", imagen="f.jpg")
              for i in range(10)]
        sel = self.r["seleccionar_top_noticias"](ns, limite=10)
        self.assertEqual(len(sel), 10)


class ImagenHostBloqueadoTests(unittest.TestCase):
    def test_espera_24h_sport_y_6h_resto(self):
        ahora = datetime(2026, 12, 19, 20, 0, tzinfo=timezone.utc)
        hace_12h = (ahora - timedelta(hours=12)).isoformat()
        noticias = [
            {"titulo": "s", "enlace": "https://www.sport.es/x",
             "fecha": "2026-12-19T18:00:00+00:00",
             "competicion": "laliga", "deporte": "futbol"},
            {"titulo": "m", "enlace": "https://www.marca.com/y",
             "fecha": "2026-12-19T18:00:00+00:00",
             "competicion": "laliga", "deporte": "futbol"},
        ]
        fallos = {n["enlace"]: {"intentos": 1, "ultimo": hace_12h,
                                 "via": gen.VIA_LECTURA}
                  for n in noticias}
        candidatas = gen.candidatas_imagen(noticias, fallos, ahora)
        self.assertEqual([n["titulo"] for n in candidatas], ["m"])


class SincronizarFutbolTests(unittest.TestCase):
    def test_torneos_solo_en_su_anio(self):
        self.assertEqual(sinc.temporadas_a_consultar("WC", (2025, 2026)),
                         [2026])
        self.assertEqual(sinc.temporadas_a_consultar("EC", (2025, 2026)),
                         [])
        self.assertEqual(sinc.temporadas_a_consultar("EC", (2027, 2028)),
                         [2028])
        self.assertEqual(sinc.temporadas_a_consultar("PD", (2025, 2026)),
                         [2025, 2026])

    def test_conserva_tabla_de_liga_ausente(self):
        nuevas = [{"codigo_competicion": "PD", "equipo": "A"}]
        anteriores = [{"codigo_competicion": "PD", "equipo": "Viejo"},
                      {"codigo_competicion": "PL", "equipo": "B"}]
        resultado = sinc.conservar_tablas_anteriores(nuevas, anteriores)
        self.assertEqual([r["equipo"] for r in resultado], ["A", "B"])


class DatosFichajesTests(unittest.TestCase):
    def test_fabrizio_hoy_ordenado_sin_duplicados(self):
        datos = json.loads(
            (RAIZ / "datos_fichajes.json").read_text(encoding="utf-8"))
        enlaces = [n["enlace"] for n in datos["noticias"]]
        self.assertEqual(len(enlaces), len(set(enlaces)))
        fechas = [n["fecha"] for n in datos["noticias"]]
        self.assertEqual(fechas, sorted(fechas, reverse=True))
        self.assertIn("https://www.instagram.com/p/DhJEh5pkTai/", enlaces)
        self.assertIn("https://www.instagram.com/p/DhJBk7HEVSJ/", enlaces)

    def test_porra_escudos_desde_proximos(self):
        # La carga de escudos vive en porra.js, no en el HTML.
        porra = (RAIZ / "porra.js").read_text(encoding="utf-8")
        self.assertIn('fetch("./datos_proximos.json"', porra)
        self.assertIn('fetch("./datos_marcadores.json"', porra)
        self.assertIn("Promise.allSettled", porra)


if __name__ == "__main__":
    unittest.main()
