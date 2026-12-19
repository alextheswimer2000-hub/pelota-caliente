"""Caché de enlaces Google con clave hash (tras PR #174).

La clave histórica era la URL entera de Google News (token opaco de
~381 caracteres, incompresible): 500 entradas = 247 KB de los
334 KB de noticias.json (137 de 156 KB gzip) que descargan portada
y marcadores sin que el frontend la use. Ahora la clave es el hash
de 16 hex del id de artículo y las claves viejas se migran al leer.

Uso: python3 tests/test_cache_google_compacta.py
"""
import gzip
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


class CacheGoogleCompactaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cargar_recolector()

    def test_clave_corta_y_estable_ante_oc_y_host(self):
        clave = self.r["clave_cache_google"]
        a = clave("https://news.google.com/rss/articles/CBMiABC123?oc=5")
        b = clave("https://www.google.com/articles/CBMiABC123?oc=9")
        self.assertEqual(a, b)
        self.assertRegex(a, r"^[0-9a-f]{16}$")
        self.assertNotEqual(
            a, clave("https://news.google.com/rss/articles/CBMiXYZ999?oc=5"))

    def test_migracion_de_claves_historicas_sin_doble_hash(self):
        compactar = self.r["compactar_cache_google"]
        vieja = "https://news.google.com/rss/articles/CBMiABC123?oc=5"
        una = compactar({vieja: "https://medio.example/nota"})
        self.assertEqual(list(una.values()), ["https://medio.example/nota"])
        # Segunda pasada (ya migrada): la clave no se vuelve a hashear.
        self.assertEqual(compactar(una), una)
        self.assertEqual(compactar(None), {})
        self.assertEqual(compactar("no-es-dict"), {})

    def test_acierto_de_cache_migrada_sin_red(self):
        r = self.r
        vieja = "https://news.google.com/rss/articles/CBMiABC123?oc=5"
        r["ENLACES_RESUELTOS_GOOGLE"] = r["compactar_cache_google"](
            {vieja: "https://medio.example/nota"})
        # Mismo artículo con otro ?oc=: acierta sin resolver de nuevo.
        self.assertEqual(
            r["enlace_publicacion"](
                "https://news.google.com/rss/articles/CBMiABC123?oc=9"),
            "https://medio.example/nota")
        self.assertEqual(r["RESOLUCIONES_GOOGLE_ESTA_EJECUCION"], 0)

    def test_noticias_json_baja_de_peso_al_compactar(self):
        datos = json.loads((RAIZ / "noticias.json").read_text("utf-8"))
        antes = (RAIZ / "noticias.json").read_bytes()
        datos["enlaces_resueltos_google"] = self.r["compactar_cache_google"](
            datos.get("enlaces_resueltos_google", {}))
        datos["intentos_resolucion_google"] = self.r["compactar_cache_google"](
            datos.get("intentos_resolucion_google", {}))
        despues = json.dumps(datos, ensure_ascii=False, indent=2).encode()
        # La caché compacta conserva todas las entradas...
        self.assertEqual(
            len(datos["enlaces_resueltos_google"]),
            len(json.loads(antes)["enlaces_resueltos_google"]))
        # ...y el publicado ya viene compacto (2026-12-19: claves hash
        # de 16 hex; compactar de nuevo ya no encoge el archivo, que
        # era lo que este test medía cuando la caché era histórica).
        for clave in datos["enlaces_resueltos_google"]:
            self.assertRegex(clave, r"^[0-9a-f]{16}$")
        self.assertLessEqual(len(despues), len(antes) + 1024)
        self.assertLess(len(antes), 220_000)


if __name__ == "__main__":
    unittest.main()
