"""Contenido tras #355: MD 34/100 en vivo pese al tope 25.

El relleno forzado final metia primero las apartadas solo por
tope por medio, antes que candidatas de otros medios apartadas
por calidad o mas viejas. Si hay pool de otros medios, el tope
se respeta; solo se salta para no dejar la portada corta.
"""
import pathlib, sys, unittest
RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ)); sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector

def _n(i, medio, fecha):
    return {"titulo": f"Pieza {medio} numero {i}", "medio": medio,
            "competicion": "laliga", "deporte": "futbol",
            "enlace": f"https://example.com/{medio}/{i}",
            "fecha": fecha, "imagen": "https://example.com/f.jpg",
            "resumen_propio": "Resumen propio."}

class ContenidoTras355(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.r = cargar_recolector()
    def test_relleno_final_respeta_tope_si_hay_otros_medios(self):
        noticias = (
            [_n(i, "Mundo Deportivo", f"2026-12-28T03:{59-i:02d}:00+00:00") for i in range(40)]
            + [_n(i, f"Medio {i % 8}", f"2026-12-26T20:{i % 60:02d}:00+00:00") for i in range(80)])
        sel = self.r["seleccionar_top_noticias"](noticias, limite=100)
        self.assertEqual(len(sel), 100)
        self.assertLessEqual(sum(1 for n in sel if n["medio"] == "Mundo Deportivo"), 25)

if __name__ == "__main__": unittest.main()
