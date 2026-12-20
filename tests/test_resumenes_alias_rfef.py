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
import sincronizar_bdfutbol as bdf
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



class CifrasV2Tests(unittest.TestCase):
    def test_por_ciento_no_inventa_un_cien(self):
        self.assertEqual(gen._cifras("50 por ciento de posesión"), {"50"})
        self.assertEqual(gen._cifras("cien por cien"), {"100"})

    def test_millones_vago_no_exige_un_millon(self):
        self.assertEqual(gen._cifras("millones de euros"), set())
        self.assertEqual(gen._cifras("un millón de euros"), {"1000000"})
        self.assertEqual(gen._cifras("medio millón"), {"500000"})

    def test_femeninas_y_compuestos_con_articulo(self):
        self.assertEqual(gen._cifras("doscientas personas"), {"200"})
        self.assertEqual(gen._cifras("treinta y una jornadas"), {"31"})
        self.assertEqual(gen._cifras("cuarenta y un millones"), {"41000000"})
        self.assertEqual(gen._cifras("veintiuna jornadas"), {"21"})

    def test_colectivos(self):
        self.assertEqual(gen._cifras("una docena de goles"), {"12"})
        self.assertEqual(gen._cifras("media docena de goles"), {"6"})
        self.assertEqual(gen._cifras("firmó un hat-trick"), {"3"})
        self.assertEqual(gen._cifras("póker de goles"), {"4"})

    def test_separadores_es_en(self):
        self.assertEqual(gen._cifras("1.000 aficionados"), {"1000"})
        self.assertEqual(gen._cifras("1,000 fans"), {"1000"})
        self.assertEqual(gen._cifras("35,5 millones"), {"35500000"})
        self.assertEqual(gen._cifras("35.5 million"), {"35500000"})

    def test_periodo_y_competicion_no_son_cifra(self):
        self.assertEqual(gen._cifras("marcó en la segunda parte"), set())
        self.assertEqual(gen._cifras("Primera RFEF"), set())
        self.assertEqual(gen._cifras("second half"), set())
        self.assertEqual(gen._cifras("quedó segundo"), {"2"})


class SegundaPasadaV2Tests(unittest.TestCase):
    def test_sin_penalizar_aplazados(self):
        fuente = _leer("generar_resumenes_ia.py")
        self.assertIn("aplazados_segunda_pasada", fuente)
        self.assertIn("presupuesto_agotado(segunda=True)", fuente)
        bloque = fuente.split("for noticia, motivo in reintentables:")[1]
        bloque = bloque.split("estado, motivo_final")[0]
        self.assertNotIn("registrar_fallo", bloque)
        self.assertNotIn("descartes", bloque)

    def test_minuto_a_minuto_no_resumible(self):
        for enlace, titulo in (
                ("https://m.example/minuto-a-minuto/1", "Partido"),
                ("https://m.example/noticia", "Osasuna, minuto a minuto"),
                ("https://m.example/watch/1", "Resumen"),
                ("https://m.example/liveblog/1", "Partido")):
            self.assertTrue(
                gen.motivo_no_resumible(
                    {"enlace": enlace, "titulo": titulo}), (enlace, titulo))


class AliasCuatroListasTests(unittest.TestCase):
    def test_las_cuatro_listas_son_identicas(self):
        import json as _json
        esperada = dict(sinc.ALIAS_RFEF)
        self.assertEqual(len(esperada), 34)
        self.assertEqual(dict(bdf.RFEF_CLUB_ALIASES), esperada)
        for nombre in ("clasificaciones.html", "equipo.html"):
            fuente = _leer(nombre)
            bloque = re.search(r'\{"Barça Atlètic".*?\}', fuente).group(0)
            self.assertEqual(_json.loads(bloque), esperada, nombre)

    def test_equipo_casa_por_short_name_sin_proveedor_vacio(self):
        fuente = _leer("equipo.html")
        self.assertIn("row.club_short_name", fuente)
        self.assertIn("row.provider_club_id&&club.provider_club_id", fuente)

if __name__ == "__main__":
    unittest.main()class AliasCuatroListasTests(unittest.TestCase):
    def test_aliases_compartidos_con_clasificaciones(self):
        import json as _json
        esperada = dict(sinc.ALIAS_RFEF)
        self.assertEqual(len(esperada), 34)
        self.assertEqual(dict(bdf.RFEF_CLUB_ALIASES), esperada)
        fuente = _leer("clasificaciones.html")
        match = re.search(r'const ALIAS_RFEF_RAW=(\{.*?\});', fuente)
        self.assertIsNotNone(match, "clasificaciones debe publicar el mapa de alias")
        self.assertEqual(_json.loads(match.group(1)), esperada)

    def test_ficha_equipo_resuelve_por_nombre_corto(self):
        fuente = _leer("equipo.html")
        self.assertIn("row.club_short_name", fuente)
        self.assertIn("row.provider_club_id&&club.provider_club_id", fuente)


if __name__ == "__main__":
    unittest.main()
