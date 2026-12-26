"""Contenido tras #325 (2026-12-26): top-100 de las 14:41 UTC.

82/100 resúmenes propios y 93/100 imágenes. Las 7 sin foto
eran 2 directos MD, 3 SPORT y 2 boxeo ESPN Deportes, todas
sin resumen: SPORT/ESPN tienen calidad de cupo 0 (resumible
+2, host bloqueado sin foto -2) y el suelo >=0 las reservaba
en paneles Bundesliga/Ligue 1 y Más deportes. Además «AS» y
«Diario AS» contaban como medios distintos para el tope.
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


class ContenidoTras325(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_sin_foto_ni_resumen_no_se_reserva_en_panel(self):
        noticias = [
            _n("SPORT sin nada de Bundesliga", "SPORT", "bundesliga",
               "https://www.sport.es/es/noticias/bundesliga/pieza",
               "2026-12-26T14:40:00+00:00"),
            _n("Boxeo ESPN sin nada", "ESPN Deportes", "deportes",
               "https://espndeportes.espn.com/boxeo/nota/_/id/1",
               "2026-12-26T14:39:00+00:00", deporte="boxeo"),
        ]
        for i in range(12):
            noticias.append(_n(
                f"Crónica con foto y resumen número {i}", "MARCA",
                "laliga", f"https://www.marca.com/futbol/c-{i}.html",
                f"2026-12-26T13:{50 - i:02d}:00+00:00",
                imagen="https://example.com/f.jpg",
                resumen_propio="Resumen propio."))
        sel = self.r["seleccionar_top_noticias"](noticias, limite=10)
        titulos = [n["titulo"] for n in sel]
        self.assertEqual(len(sel), 10)
        self.assertNotIn("SPORT sin nada de Bundesliga", titulos)
        self.assertNotIn("Boxeo ESPN sin nada", titulos)

    def test_as_y_diario_as_cuentan_como_un_medio(self):
        noticias = []
        for i in range(20):
            medio = "AS" if i % 2 == 0 else "Diario AS"
            noticias.append(_n(
                f"Pieza AS número {i} de LaLiga", medio, "laliga",
                f"https://as.com/futbol/pieza-{i}.html",
                f"2026-12-26T14:{59 - i:02d}:00+00:00",
                imagen="https://example.com/f.jpg",
                resumen_propio="Resumen propio."))
        for i in range(20):
            noticias.append(_n(
                f"Crónica MARCA número {i}", "MARCA", "laliga",
                f"https://www.marca.com/futbol/m-{i}.html",
                f"2026-12-26T12:{59 - i:02d}:00+00:00",
                imagen="https://example.com/f.jpg",
                resumen_propio="Resumen propio."))
        sel = self.r["seleccionar_top_noticias"](noticias, limite=35)
        as_total = [n for n in sel
                    if n["medio"] in ("AS", "Diario AS")]
        self.assertEqual(len(sel), 35)
        self.assertLessEqual(len(as_total), 30)


if __name__ == "__main__":
    unittest.main()
