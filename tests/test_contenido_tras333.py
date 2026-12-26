"""Contenido tras #333 (2026-12-26 19:49 UTC).

Top-100 vivo: 86/100 resúmenes propios y 96/100 imágenes (antes
90/97; directos/vídeos frescos con foto y 4 resumibles en espera
de reintento). Duplicados que escapaban: crónica Celtics-Heat x2
de MARCA («aniquilan» no era verbo de desenlace) y la misma rueda
de Sekulic en MD/MARCA (la cita de MD llega truncada, sin comilla
de cierre). Clasificación: Alianza Lima (Liga 1/Copa Libertadores)
salía «laliga» porque «la Liga 1» contiene «la liga».
"""
import pathlib
import sys
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "tests"))
from test_contenido_240 import cargar_recolector  # noqa: E402


def _n(titulo, medio, competicion, fecha, enlace="https://example.com/x"):
    return {"titulo": titulo, "medio": medio,
            "competicion": competicion, "deporte": "baloncesto",
            "enlace": enlace, "fecha": fecha,
            "imagen": "https://example.com/f.jpg",
            "resumen_propio": "Resumen propio."}


class ContenidoTras333(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_cronica_nba_aniquilan_no_duplica(self):
        noticias = [
            _n("Los Celtics aniquilan a los Heat", "MARCA", "nba",
               "2026-12-25T23:00:00+00:00"),
            _n("Los Celtics aniquilan a los Heat y mandan un "
               "mensaje a la NBA", "MARCA", "nba",
               "2026-12-25T22:03:33+00:00"),
        ]
        res, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual(descartadas, 1)
        self.assertEqual(len(res), 1)

    def test_cronicas_distintas_mismo_verbo_se_quedan(self):
        noticias = [
            _n("Los Celtics aniquilan a los Heat", "MARCA", "nba",
               "2026-12-25T23:00:00+00:00"),
            _n("Los Lakers aniquilan a los Suns", "MARCA", "nba",
               "2026-12-25T22:00:00+00:00"),
        ]
        res, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(res), 2)

    def test_cita_truncada_sin_cierre_no_duplica(self):
        noticias = [
            _n('Sekulic, antes del Clásico: "Estos días han sido '
               'muy importantes. He podido apreciar un cambio en '
               'el ambiente del equipo. Hay más…',
               "Mundo Deportivo", "acb", "2026-12-26T16:11:02+00:00"),
            _n('Sekulic: "Veo un cambio en el ambiente, todos '
               'empiezan a creer"',
               "MARCA", "acb", "2026-12-26T14:39:12+00:00"),
        ]
        res, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual(descartadas, 1)
        self.assertEqual(len(res), 1)

    def test_citas_distintas_mismo_entrenador_se_quedan(self):
        noticias = [
            _n('Sekulic: "Tenemos que defender mucho mejor en el '
               'Clásico de mañana"',
               "Mundo Deportivo", "acb", "2026-12-26T16:11:02+00:00"),
            _n('Sekulic: "Veo un cambio en el ambiente, todos '
               'empiezan a creer"',
               "MARCA", "acb", "2026-12-26T14:39:12+00:00"),
        ]
        res, descartadas = self.r["deduplicar_casi_identicas"](noticias)
        self.assertEqual(descartadas, 0)
        self.assertEqual(len(res), 2)

    def test_libertadores_liga1_no_es_laliga(self):
        clasificar = self.r["clasificar"]
        self.assertEqual(
            clasificar(
                "Infobae",
                "Alianza Lima anunció la renovación de Esteban "
                "Pavez para la Liga 1 y Copa Libertadores 2027",
                "https://news.google.com/rss/articles/CBMi123",
                "laliga"),
            "internacional")
        # LaLiga de verdad sigue siendo LaLiga.
        self.assertEqual(
            clasificar("MARCA", "El líder de LaLiga visita el "
                       "Bernabéu", "https://www.marca.com/x.html",
                       "general"),
            "laliga")
        self.assertEqual(
            clasificar("AS", "La Liga entra en su parón navideño",
                       "https://as.com/x", "general"),
            "laliga")


if __name__ == "__main__":
    unittest.main()
