"""Páginas de partido ACB fuera del top-100 (2026-12-19, tras #146).

«Unicaja vs Asisa Joventut Dec 19, 2026» y su gemela «19 dic 2026»
ocupaban 4 de los 6 huecos del cupo ACB sin foto ni resumen.
"""
import pathlib
import sys
import types
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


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


class TestPaginaPartido(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f = staticmethod(cargar_recolector()["titulo_es_pagina_partido"])

    def test_paginas_acb_reales_descartadas(self):
        for titulo in (
            "Unicaja vs Asisa Joventut Dec 19, 2026",
            "Unicaja vs Asisa Joventut 19 dic 2026",
            "UCAM Murcia vs Recoletas Salud San Pablo Burgos Dec 19, 2026",
            "UCAM Murcia vs Recoletas Salud San Pablo Burgos 19 dic 2026",
            "Real Madrid vs Barça 20/12/2026",
            # Títulos crudos del RSS de Google News, con sufijo de medio
            "Unicaja vs Asisa Joventut Dec 19, 2026 - ACB",
            "UCAM Murcia vs Recoletas Salud San Pablo Burgos 19 dic 2026 - ACB",
        ):
            self.assertTrue(self.f(titulo), titulo)

    def test_noticias_con_vs_se_quedan(self):
        for titulo in (
            "Lakers vs Wolves: Doncic derriba un récord de 53 años",
            "El Unicaja gana al Joventut en la Liga ACB",
            "Unicaja vs Joventut, el duelo de la jornada en la ACB",
            "Doncic, listo para el Lakers vs Wolves de Navidad",
            "Gregor Glas seguirá en el FIATC Girona hasta final de temporada - ACB",
            "Novedades y parte médico de la Jornada 13 de la Liga Endesa 2026-27 - ACB",
        ):
            self.assertFalse(self.f(titulo), titulo)


if __name__ == "__main__":
    unittest.main()
