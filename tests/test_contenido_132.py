"""Contenido/datos tras PR #131 (2026-12-19): AMP ante 403, texto
ESPN incrustado, cola editorial sincronizada y pasada de imágenes.

Sin red ni secretos. Uso: python3 -m unittest tests.test_contenido_132
"""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import requests

import generar_resumenes_ia as gen


def noticia(titulo, enlace, resumen=None, imagen=None):
    n = {"titulo": titulo, "medio": "Medio", "enlace": enlace,
         "fecha": "2026-12-19T18:00:00+00:00", "competicion": "laliga",
         "deporte": "futbol"}
    if resumen:
        n["resumen_propio"] = resumen
    if imagen:
        n["imagen"] = imagen
    return n


class VariantesAmpTests(unittest.TestCase):
    def test_mismo_dominio_y_articulo(self):
        variantes = gen.variantes_amp(
            "https://www.sport.es/es/noticias/barca/x-137673799?utm=1")
        self.assertEqual(variantes, [
            "https://www.sport.es/es/noticias/barca/x-137673799"
            "?outputType=amp",
            "https://www.sport.es/es/noticias/barca/x-137673799/amp",
        ])

    def test_ya_amp_no_genera_variantes(self):
        self.assertEqual(gen.variantes_amp(
            "https://as.com/futbol/x/?outputType=amp"), [])
        self.assertEqual(gen.variantes_amp(
            "https://as.com/futbol/x/amp"), [])


class ObtenerTextoAmpTests(unittest.TestCase):
    def _http_error(self, codigo):
        respuesta = requests.Response()
        respuesta.status_code = codigo
        return requests.HTTPError(response=respuesta)

    def test_403_prueba_amp_del_mismo_medio(self):
        texto = "x" * 400
        with patch.object(gen, "_obtener_texto_original",
                          side_effect=[self._http_error(403),
                                       (texto, "amp", "foto.jpg")]) as mock:
            salida = gen.obtener_texto_original(
                "https://www.sport.es/es/noticias/barca/x-1")
        self.assertEqual(salida, (texto, "amp", "foto.jpg"))
        self.assertIn("outputType=amp", mock.call_args_list[1][0][0])

    def test_403_y_amp_falla_relanza_original(self):
        with patch.object(gen, "_obtener_texto_original",
                          side_effect=[self._http_error(403),
                                       self._http_error(403),
                                       self._http_error(404)]):
            with self.assertRaises(requests.HTTPError) as ctx:
                gen.obtener_texto_original(
                    "https://www.sport.es/es/noticias/barca/x-1")
        self.assertEqual(ctx.exception.response.status_code, 403)

    def test_404_no_prueba_amp(self):
        with patch.object(gen, "_obtener_texto_original",
                          side_effect=self._http_error(404)) as mock:
            with self.assertRaises(requests.HTTPError):
                gen.obtener_texto_original("https://as.com/futbol/x/")
        self.assertEqual(mock.call_count, 1)

    def test_poco_texto_prueba_amp(self):
        with patch.object(gen, "_obtener_texto_original",
                          side_effect=[("corto", "url", ""),
                                       ("y" * 500, "amp", "f.jpg")]):
            texto, _detalle, imagen = gen.obtener_texto_original(
                "https://www.elperiodico.com/es/deportes/x-1")
        self.assertEqual(len(texto), 500)
        self.assertEqual(imagen, "f.jpg")


class TextoEstructuradoTests(unittest.TestCase):
    def test_espnfitt_asignacion(self):
        cuerpo = ("El delantero marcó dos goles en el partido de anoche "
                  "ante su afición y el entrenador celebró el triunfo "
                  "del equipo en la rueda de prensa posterior al duelo. ") * 3
        script = ("window['__espnfitt__'] = {\"story\": {\"text\": \""
                  + cuerpo + "\"}};")
        textos = gen._textos_estructurados([script])
        self.assertTrue(any("delantero" in t for t in textos))

    def test_script_codigo_no_json_se_ignora(self):
        self.assertEqual(gen._textos_estructurados(
            ["var x = 1; console.log(x);"]), [])


class ColaEditorialTests(unittest.TestCase):
    def test_cuenta_solo_pendientes_y_resumibles_primero(self):
        noticias = [
            noticia("Directo", "https://as.com/x-en-directo"),
            noticia("Con resumen", "https://as.com/y", resumen="r" * 90),
            noticia("Resumible", "https://as.com/z"),
        ]
        cola = gen.construir_cola_editorial(noticias)
        self.assertEqual(cola["total_pendientes"], 2)
        self.assertEqual(cola["noticias"][0]["titulo"], "Resumible")
        self.assertTrue(cola["noticias"][0]["resumible_auto"])
        self.assertEqual(cola["noticias"][1]["motivo_no_resumible"],
                         "directo_en_vivo")


class CandidatasImagenTests(unittest.TestCase):
    def test_incluye_directos_y_resumidas_excluye_indirectos(self):
        ahora = datetime(2026, 12, 19, 19, 0, tzinfo=timezone.utc)
        noticias = [
            noticia("Directo sin foto", "https://as.com/x-en-directo"),
            noticia("Resumida sin foto", "https://sport.es/y",
                    resumen="r" * 90),
            noticia("Con foto", "https://as.com/z", imagen="f.jpg"),
            noticia("Google", "https://news.google.com/rss/articles/abc"),
            noticia("YouTube", "https://www.youtube.com/watch?v=1"),
        ]
        candidatas = gen.candidatas_imagen(noticias, {}, ahora)
        self.assertEqual([n["titulo"] for n in candidatas],
                         ["Resumida sin foto", "Directo sin foto"])

    def test_espera_tras_fallo_reciente(self):
        ahora = datetime(2026, 12, 19, 19, 0, tzinfo=timezone.utc)
        noticias = [noticia("Sin foto", "https://sport.es/y")]
        fallos = {"https://sport.es/y": {
            "intentos": 1,
            "via": gen.VIA_LECTURA,
            "ultimo": (ahora - timedelta(hours=1)).isoformat()}}
        self.assertEqual(gen.candidatas_imagen(noticias, fallos, ahora), [])
        # Un fallo de la vía de lectura anterior no bloquea: la AMP
        # del propio medio aún no se ha probado para esa foto.
        fallos["https://sport.es/y"]["via"] = gen.VIA_LECTURA - 1
        self.assertEqual(len(gen.candidatas_imagen(
            noticias, fallos, ahora)), 1)
        fallos["https://sport.es/y"]["via"] = gen.VIA_LECTURA
        # SPORT bloquea también la AMP (403): su foto espera 24 h
        # entre reintentos, no las 6 h del resto de medios.
        fallos["https://sport.es/y"]["ultimo"] = (
            ahora - timedelta(hours=25)).isoformat()
        self.assertEqual(len(gen.candidatas_imagen(
            noticias, fallos, ahora)), 1)


if __name__ == "__main__":
    unittest.main()
