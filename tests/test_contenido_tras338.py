"""Contenido tras #338 (2026-12-27): Mundo Deportivo 36/100 pese
al tope de 25 por medio, porque las frescas resumibles apartadas
solo por el tope entraban forzadas antes de mirar el resto de
24-48 h de otros medios. Cobertura viva 91/100 resumenes y
97/100 imagenes.
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


def _n(i, medio, fecha):
    return {"titulo": f"Pieza {medio} numero {i}", "medio": medio,
            "competicion": "laliga", "deporte": "futbol",
            "enlace": f"https://example.com/{medio}/{i}",
            "fecha": fecha, "imagen": "https://example.com/f.jpg",
            "resumen_propio": "Resumen propio."}


class ContenidoTras338(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_tope_medio_no_se_salta_con_frescas_resumibles(self):
        noticias = (
            [_n(i, "Mundo Deportivo",
                f"2026-12-27T03:{59 - i:02d}:00+00:00")
             for i in range(40)]
            + [_n(i, f"Medio {i % 8}",
                  f"2026-12-26T10:{i % 60:02d}:00+00:00")
               for i in range(80)])
        sel = self.r["seleccionar_top_noticias"](noticias, limite=100)
        self.assertEqual(len(sel), 100)
        md = sum(1 for n in sel
                 if n["medio"] == "Mundo Deportivo")
        self.assertLessEqual(md, 25)


if __name__ == "__main__":
    unittest.main()
