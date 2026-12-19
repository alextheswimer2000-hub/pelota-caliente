"""Tanda A contenido/RFEF: cifras en palabras, diagnóstico y alias.

Sin red ni secretos. Uso: python3 -m unittest tests.test_resumenes_alias_rfef
"""
import os
import re
import unittest

os.environ.setdefault("PITCHAPI_API_KEY", "test-key")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")

import generar_resumenes_ia as gen
import sincronizar_clasificaciones as sinc

RAIZ = os.path.join(os.path.dirname(__file__), "..")


def _leer(nombre):
    with open(os.path.join(RAIZ, nombre), encoding="utf-8") as archivo:
        return archivo.read()


class CifrasEnPalabrasTests(unittest.TestCase):
    def test_palabra_respaldada_por_digito(self):
        self.assertEqual(gen._cifras("marcó tres goles"), {"3"})
        ok, _ = gen.validar_resumen(
            "El delantero marcó tres goles en una noche enorme para su "
            "equipo, que celebró el triunfo con su afición en el estadio.",
            "titular", "El delantero marcó 3 goles anoche en el estadio.")
        self.assertTrue(ok)

    def test_palabra_sin_respaldo_rechazada(self):
        ok, motivo = gen.validar_resumen(
            "El delantero marcó tres goles en una noche enorme para su "
            "equipo, que celebró el triunfo con su afición en el estadio.",
            "titular", "El delantero marcó dos goles anoche en el estadio.")
        self.assertFalse(ok)
        self.assertEqual(motivo, "cifras_sin_respaldo")

    def test_compuestos_y_multiplicadores(self):
        self.assertEqual(gen._cifras("treinta y cinco millones"), {"35000000"})
        self.assertEqual(gen._cifras("35 millones"), {"35000000"})
        self.assertEqual(gen._cifras("ciento veinte mil personas"), {"120000"})
        self.assertEqual(gen._cifras("thirty-five"), {"35"})

    def test_ordinales_colectivos_y_articulos(self):
        self.assertEqual(gen._cifras("quedó segundo"), {"2"})
        self.assertEqual(gen._cifras("firmó un doblete"), {"2"})
        self.assertEqual(gen._cifras("una gran noche"), set())


class DiagnosticoCoherenteTests(unittest.TestCase):
    def test_motivo_espejo_identico(self):
        fuente = _leer("actualizar_noticias.py")
        bloque = re.search(r'def motivo_no_resumible.*?\n    return ""\n',
                           fuente, re.S).group(0)
        espacio = {}
        exec(bloque, espacio)  # noqa: S102 - espejo bajo prueba
        espejo = espacio["motivo_no_resumible"]
        casos = [
            ("", "Sin enlace"), ("https://youtu.be/x", "Vídeo"),
            ("https://news.google.com/x", "Indirecto"),
            ("https://m.example/live/1", "Partido"),
            ("https://m.example/noticia", "Final en directo"),
            ("https://m.example/noticia", "Matchday live"),
            ("https://m.example/videos/1", "Vídeo"),
            ("https://m.example/clasificacion", "Tabla"),
            ("https://m.example/noticia", "Crónica del partido"),
        ]
        for enlace, titulo in casos:
            self.assertEqual(
                espejo(enlace, titulo),
                gen.motivo_no_resumible({"enlace": enlace, "titulo": titulo}),
                (enlace, titulo))

    def test_ambos_publican_mismo_diagnostico(self):
        for nombre in ("actualizar_noticias.py", "generar_resumenes_ia.py"):
            fuente = _leer(nombre)
            for clave in ("diagnostico_resumenes", "pendientes_resumibles",
                          "no_resumibles_total",
                          "cobertura_sobre_resumibles_pct"):
                self.assertIn(clave, fuente, (nombre, clave))

    def test_segunda_pasada_presente(self):
        fuente = _leer("generar_resumenes_ia.py")
        self.assertIn("reintentables", fuente)
        self.assertIn("es_segunda=True", fuente)


class AliasRfefTests(unittest.TestCase):
    def test_los_cuatro_que_faltaban(self):
        self.assertEqual(sinc._canonico_rfef("Barça Atlètic"), "Barcelona Atlètic")
        self.assertEqual(sinc._canonico_rfef("C. A. Osasuna Promesas"), "Osasuna B")
        self.assertEqual(sinc._canonico_rfef('U. D. Logroñés "B"'), "UD Logroñés B")
        self.assertEqual(sinc._canonico_rfef("Atlético Albacete"), "Albacete B")

    def test_sin_confusion_entre_logrones(self):
        self.assertEqual(sinc._canonico_rfef("SD Logroñés"), "SD Logroñés")
        self.assertNotEqual(sinc._canonico_rfef("SD Logroñés"),
                            sinc._canonico_rfef("UD Logroñés"))

    def test_alias_en_paginas(self):
        for nombre in ("clasificaciones.html", "equipo.html"):
            fuente = _leer(nombre)
            self.assertIn("ALIAS_RFEF", fuente, nombre)
            self.assertIn("Barcelona Atlètic", fuente, nombre)
            self.assertIn("Albacete B", fuente, nombre)
        self.assertIn("club_short_name", _leer("clasificaciones.html"))
        self.assertIn("con ficha enlazada", _leer("clasificaciones.html"))


if __name__ == "__main__":
    unittest.main()
