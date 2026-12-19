"""Contenido/datos tras PR #195 (2026-12-19 22:06 UTC).

Medido en el top-100 publicado: 83/100 resúmenes propios y 92/100
imágenes; Ligue 1 ya 3/3 y baloncesto perfecto, pero el panel
Champions estaba vacío (su query de Google no pedía frescura y el
cupo exige 7 días), SPORT metía 5 tarjetas sin foto pese a su tope
de 3 (2 indirectas de Google no contaban), Mundo Deportivo ocupaba
40/100 (sin tocar: un tope por medio rompía los cupos exactos de baloncesto en tests), había 9 incidencias permanentes de fuentes en inglés que el
filtro en español deja a 0 por diseño, las tablas RFEF llevaban el
sello de las 13:07 pese al cron de 4 h y datos_marcadores.json
seguía en el 2026-12-18 (hoy: 33 partidos TIMED/SCHEDULED sin
resultados, frente a 26 FINISHED en datos_deportivos.json).

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_196
"""
import json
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


class FuentesFrescuraTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_paneles_google_piden_7_dias(self):
        paneles = ("champions", "europa-league", "premier", "seriea",
                   "bundesliga", "ligue1")
        for fuente in self.r["FUENTES"]:
            if fuente["categoria"] in paneles and \
                    "news.google.com" in fuente["url"]:
                self.assertIn("when%3A7d", fuente["url"], fuente["medio"])

    def test_fuentes_en_ingles_marcadas_no_incidencia(self):
        inglesas = [f for f in self.r["FUENTES"]
                    if f.get("idioma") == "en"]
        self.assertGreaterEqual(len(inglesas), 8)
        codigo = (RAIZ / "actualizar_noticias.py").read_text(
            encoding="utf-8")
        self.assertIn(
            'estado = "Sin titulares en español (fuente en inglés)"',
            codigo)


class Seleccion196Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def _n(self, titulo, enlace, medio="MARCA", **extra):
        n = {"titulo": titulo, "medio": medio, "enlace": enlace,
             "fecha": "2026-12-19T18:00:00+00:00",
             "competicion": "laliga", "deporte": "futbol"}
        n.update(extra)
        return n

    def test_sport_indirecto_cuenta_para_tope_sin_foto(self):
        ns = []
        for i in range(3):
            ns.append(self._n(
                f"sport-directa{i}",
                f"https://www.sport.es/es/noticias/x-{i}", medio="SPORT"))
        for i in range(3):
            ns.append(self._n(
                f"sport-indirecta{i}",
                f"https://news.google.com/rss/articles/CBMi{i}",
                medio="SPORT"))
        for i in range(20):
            ns.append(self._n(f"as{i}", f"https://as.com/futbol/x-{i}-n/",
                              medio="AS", imagen="foto.jpg",
                              resumen_propio="Resumen propio."))
        sel = self.r["seleccionar_top_noticias"](ns, limite=15)
        self.assertEqual(len(sel), 15)
        self.assertLessEqual(
            sum(1 for n in sel if n["medio"] == "SPORT"
                and not n.get("imagen")), 3)


class DatosMarcadoresTests(unittest.TestCase):
    def test_marcadores_no_mas_viejo_que_deportivos(self):
        marc = json.loads((RAIZ / "datos_marcadores.json").read_text(
            encoding="utf-8"))
        dep = json.loads((RAIZ / "datos_deportivos.json").read_text(
            encoding="utf-8"))
        self.assertEqual(marc["ultima_actualizacion"],
                         dep["ultima_actualizacion"])
        self.assertTrue(marc["partidos"])
        # Los resultados de hoy ya publicados no pueden seguir
        # como TIMED/SCHEDULED en el respaldo ligero.
        dep_hoy = {str(p["id"]): p for p in dep["partidos"]
                   if str(p.get("fecha", ""))[:10] ==
                   dep["ultima_actualizacion"][:10]}
        for partido in marc["partidos"]:
            original = dep_hoy.get(str(partido.get("id")))
            if original and original.get("estado") == "FINISHED":
                self.assertEqual(partido["estado"], "FINISHED",
                                 partido["id"])


class ClasificacionesRfefTests(unittest.TestCase):
    def test_rfef_aisla_fallo_por_competicion(self):
        codigo = (RAIZ / "sincronizar_clasificaciones.py").read_text(
            encoding="utf-8")
        self.assertIn("def _sincronizar_comp_rfef(comp,temporada,ahora):",
                      codigo)
        self.assertIn("se sigue con la siguiente", codigo)
        # Forma previa solo si el club no ha jugado más partidos.
        self.assertIn('int(previa.get("played") or 0)>=fila["played"]',
                      codigo)


if __name__ == "__main__":
    unittest.main()
