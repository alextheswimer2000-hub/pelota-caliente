"""Contenido tras #329 (2026-12-26): top-100 de las 17:55 UTC.

90/100 resúmenes propios y 97/100 imágenes. Las 3 sin foto eran
2 de boxeo de ESPN Deportes (con resumen, reservadas en el cupo
de Más deportes por delante de piezas con foto) y 1 indirecto de
Google News sin foto ni resumen posible que entró por frescura
dentro de su tope. Sin foto no se reserva en Más deportes y el
indirecto sin foto ni resumen espera tras el resto reciente;
ambos vuelven por el forzado final si falta pool.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


def _n(titulo, medio, competicion, enlace, fecha, deporte="futbol",
       **extra):
    n = {"titulo": titulo, "medio": medio, "competicion": competicion,
         "deporte": deporte, "enlace": enlace, "fecha": fecha}
    n.update(extra)
    return n


def _relleno(n=12):
    return [_n(f"Crónica con foto y resumen número {i}", "MARCA",
               "laliga", f"https://www.marca.com/futbol/c-{i}.html",
               f"2026-12-26T13:{50 - i:02d}:00+00:00",
               imagen="https://example.com/f.jpg",
               resumen_propio="Resumen propio.")
            for i in range(n)]


class ContenidoTras329(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_mas_deportes_no_reserva_sin_foto_aunque_resuma(self):
        noticias = [
            _n("Boxeo ESPN con resumen sin foto", "ESPN Deportes",
               "deportes",
               "https://espndeportes.espn.com/boxeo/nota/_/id/1",
               "2026-12-26T17:50:00+00:00", deporte="boxeo",
               resumen_propio="Resumen propio."),
            _n("Boxeo ESPN con resumen sin foto 2", "ESPN Deportes",
               "deportes",
               "https://espndeportes.espn.com/boxeo/nota/_/id/2",
               "2026-12-26T17:49:00+00:00", deporte="boxeo",
               resumen_propio="Resumen propio."),
            _n("Tenis con foto y resumen", "Olé", "tenis",
               "https://www.ole.com.ar/tenis/pieza.html",
               "2026-12-26T17:40:00+00:00", deporte="tenis",
               imagen="https://example.com/f.jpg",
               resumen_propio="Resumen propio."),
        ] + _relleno()
        sel = self.r["seleccionar_top_noticias"](noticias, limite=10)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 10)
        self.assertIn("Tenis con foto y resumen", titulos)
        # Como mucho 1 ESPN sin foto por relleno (tope de host);
        # antes las 2 entraban reservadas en el cupo.
        sin_foto = [n for n in sel if not n.get("imagen")]
        self.assertLessEqual(len(sin_foto), 1)

    def test_indirecto_sin_foto_ni_resumen_no_entra_por_frescura(self):
        noticias = [
            _n("Copa Libertadores indirecta sin nada", "PrimerTiempo.CO",
               "internacional",
               "https://news.google.com/rss/articles/CBMi123",
               "2026-12-26T17:55:00+00:00"),
        ] + _relleno()
        sel = self.r["seleccionar_top_noticias"](noticias, limite=10)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 10)
        self.assertNotIn("Copa Libertadores indirecta sin nada", titulos)
        self.assertTrue(all(n.get("imagen") for n in sel))

    def test_sin_pool_suficiente_el_forzado_no_deja_corta(self):
        noticias = [
            _n("Boxeo ESPN con resumen sin foto", "ESPN Deportes",
               "deportes",
               "https://espndeportes.espn.com/boxeo/nota/_/id/1",
               "2026-12-26T17:50:00+00:00", deporte="boxeo",
               resumen_propio="Resumen propio."),
            _n("Copa Libertadores indirecta sin nada", "PrimerTiempo.CO",
               "internacional",
               "https://news.google.com/rss/articles/CBMi123",
               "2026-12-26T17:55:00+00:00"),
        ] + _relleno(3)
        sel = self.r["seleccionar_top_noticias"](noticias, limite=5)
        self.assertEqual(len(sel), 5)


if __name__ == "__main__":
    unittest.main()
