"""Contenido tras #348 (2026-12-27): cobertura viva 74/100
resumenes propios y 91/100 imagenes, Mundo Deportivo 39/100
pese al tope de 25 y con Relevo ya dentro (5). Causa: el
tope contaba «Mundo Deportivo», «Mundo Deportivo · ACB» y
«Mundo Deportivo · Euroliga» como medios distintos, 25
huecos cada uno. El medio canonico es lo de antes del
separador de seccion.
"""
import pathlib
import sys
import unittest
from datetime import datetime, timedelta, timezone

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


def _noticia(medio, indice, ahora):
    return {
        "titulo": f"Noticia {medio} {indice}",
        "medio": medio,
        "enlace": f"https://example.com/{medio}/{indice}",
        "fecha": (ahora - timedelta(minutes=indice)).isoformat(),
        "competicion": "laliga",
        "deporte": "futbol",
        "imagen": "https://example.com/foto.jpg",
        "resumen_propio": "Resumen propio.",
    }


class ContenidoTras348(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_sufijo_de_seccion_no_crea_medio_nuevo(self):
        ahora = datetime.now(timezone.utc)
        noticias = []
        # 40 de Mundo Deportivo repartidas por secciones y 80
        # de otros medios: con el tope real de 25 solo entran
        # 25 de MD en el top-100.
        for i in range(20):
            noticias.append(_noticia("Mundo Deportivo", i, ahora))
        for i in range(20, 35):
            noticias.append(
                _noticia("Mundo Deportivo · ACB", i, ahora))
        for i in range(35, 40):
            noticias.append(
                _noticia("Mundo Deportivo · Euroliga", i, ahora))
        for medio in ("Marca", "Relevo", "Olé", "SPORT"):
            for i in range(20):
                noticias.append(_noticia(medio, i, ahora))
        seleccion = self.r["seleccionar_top_noticias"](noticias)
        self.assertEqual(len(seleccion), 100)
        md = [n for n in seleccion
              if n["medio"].startswith("Mundo Deportivo")]
        self.assertLessEqual(len(md), 25)


if __name__ == "__main__":
    unittest.main()
