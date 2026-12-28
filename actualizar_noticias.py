import hashlib
import json
import re
import unicodedata
import requests
import time
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
import feedparser
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlparse


SESION = requests.Session()
REINTENTOS = Retry(
    total=3,
    connect=3,
    read=2,
    status=3,
    backoff_factor=1.2,
    status_forcelist=(429, 500, 502, 503, 504),
    allowed_methods=frozenset(["GET"]),
    respect_retry_after_header=True
)
ADAPTADOR = HTTPAdapter(max_retries=REINTENTOS, pool_connections=10, pool_maxsize=10)
SESION.mount("https://", ADAPTADOR)
SESION.mount("http://", ADAPTADOR)


FUENTES = [
    {"medio":"Marca","url":"https://e00-marca.uecdn.es/rss/futbol/primera-division.xml","categoria":"laliga"},
    {"medio":"AS","url":"https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/portada/","categoria":"general"},
    {"medio":"SPORT · Actualidad","url":"https://news.google.com/rss/search?q=site%3Asport.es%2Fes%2F+f%C3%BAtbol&hl=es&gl=ES&ceid=ES%3Aes","categoria":"general"},
    {"medio":"Mundo Deportivo","url":"https://www.mundodeportivo.com/rss/futbol.xml","categoria":"general"},
    # Relevo con RSS directo (verificado 2026-12-27: 15 piezas con
    # foto media:content): diversifica el pool fresco en espanol,
    # que en Navidad dejo Mundo Deportivo en 39/100 pese al tope
    # de 25 porque el forzado final no tenia otros medios.
    {"medio":"Relevo","url":"https://www.relevo.com/rss","categoria":"general"},
    {"medio":"BBC Sport · Fútbol","idioma":"en","url":"https://feeds.bbci.co.uk/sport/football/rss.xml","categoria":"general"},
    {"medio":"BBC Sport · Champions","idioma":"en","url":"https://feeds.bbci.co.uk/sport/football/champions-league/rss.xml","categoria":"champions"},
    {"medio":"BBC Sport · Fútbol europeo","idioma":"en","url":"https://feeds.bbci.co.uk/sport/football/european/rss.xml","categoria":"general"},
    {"medio":"BBC Sport · Premier League","idioma":"en","url":"https://feeds.bbci.co.uk/sport/football/premier-league/rss.xml","categoria":"premier"},
    {"medio":"Champions League · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Champions+League%22+football+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"champions"},
    {"medio":"Europa League · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Europa+League%22+football+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"europa-league"},
    {"medio":"Premier League · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Premier+League%22+football+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"premier"},
    {"medio":"LaLiga · Actualidad internacional","url":"https://news.google.com/rss/search?q=LaLiga+futbol+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"laliga"},
    {"medio":"Serie A · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Serie+A%22+football+Italy+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"seriea"},
    {"medio":"Bundesliga · Actualidad internacional","url":"https://news.google.com/rss/search?q=Bundesliga+football+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"bundesliga"},
    {"medio":"Ligue 1 · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Ligue+1%22+football+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"ligue1"},
    {"medio":"Copa Libertadores · Actualidad internacional","url":"https://news.google.com/rss/search?q=%22Copa+Libertadores%22+futbol+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"internacional"},
    {"medio":"MLS · Actualidad internacional","url":"https://news.google.com/rss/search?q=MLS+football+soccer+when%3A7d&hl=es&gl=ES&ceid=ES%3Aes","categoria":"internacional"},
    {"medio":"Sky Sports · Fútbol","idioma":"en","url":"https://www.skysports.com/rss/11095","categoria":"general"},
    {"medio":"The Guardian · Fútbol","idioma":"en","url":"https://www.theguardian.com/football/rss","categoria":"general"},
    {"medio":"ESPN · Fútbol","url":"https://news.google.com/rss/search?q=site%3Aespn.com%2Fsoccer&hl=en-US&gl=US&ceid=US%3Aen","categoria":"general"},
    {"medio":"ESPN Deportes · NBA","url":"https://news.google.com/rss/search?q=site%3Aespndeportes.espn.com%2Fbasquetbol%2Fnba&hl=es&gl=ES&ceid=ES%3Aes","categoria":"nba"},
    {"medio":"AS · NBA","url":"https://news.google.com/rss/search?q=site%3Aas.com%2Fbaloncesto%2Fnba&hl=es&gl=ES&ceid=ES%3Aes","categoria":"nba"},
    {"medio":"MARCA · NBA","url":"https://news.google.com/rss/search?q=site%3Amarca.com%2Fbaloncesto%2Fnba&hl=es&gl=ES&ceid=ES%3Aes","categoria":"nba"},
    {"medio":"Mundo Deportivo · NBA","url":"https://news.google.com/rss/search?q=site%3Amundodeportivo.com%2Fbaloncesto%2Fnba&hl=es&gl=ES&ceid=ES%3Aes","categoria":"nba"},
    {"medio":"ESPN · NBA","idioma":"en","url":"https://news.google.com/rss/search?q=site%3Aespn.com%2Fnba&hl=en-US&gl=US&ceid=US%3Aen","categoria":"nba"},
    {"medio":"ACB · Liga Endesa","url":"https://news.google.com/rss/search?q=site%3Aacb.com&hl=es&gl=ES&ceid=ES%3Aes","categoria":"acb"},
    {"medio":"MARCA · ACB","url":"https://news.google.com/rss/search?q=site%3Amarca.com%2Fbaloncesto%2Facb&hl=es&gl=ES&ceid=ES%3Aes","categoria":"acb"},
    {"medio":"AS · ACB","url":"https://news.google.com/rss/search?q=site%3Aas.com%2Fbaloncesto%2Facb&hl=es&gl=ES&ceid=ES%3Aes","categoria":"acb"},
    {"medio":"Mundo Deportivo · ACB","url":"https://news.google.com/rss/search?q=site%3Amundodeportivo.com%2Fbaloncesto%2Facb&hl=es&gl=ES&ceid=ES%3Aes","categoria":"acb"},
    {"medio":"MARCA · Euroliga","url":"https://news.google.com/rss/search?q=site%3Amarca.com%2Fbaloncesto%2Feuroliga&hl=es&gl=ES&ceid=ES%3Aes","categoria":"euroliga"},
    {"medio":"AS · Euroliga","url":"https://news.google.com/rss/search?q=site%3Aas.com%2Fbaloncesto%2Feuroliga&hl=es&gl=ES&ceid=ES%3Aes","categoria":"euroliga"},
    {"medio":"Mundo Deportivo · Euroliga","url":"https://news.google.com/rss/search?q=site%3Amundodeportivo.com%2Fbaloncesto%2Feuroliga&hl=es&gl=ES&ceid=ES%3Aes","categoria":"euroliga"},
    {"medio":"Eurohoops · Euroliga","url":"https://news.google.com/rss/search?q=site%3Aeurohoops.net%2Fes%2Feuroleague&hl=es&gl=ES&ceid=ES%3Aes","categoria":"euroliga"},
    {"medio":"ESPN Deportes","url":"https://news.google.com/rss/search?q=site%3Aespndeportes.espn.com&hl=es&gl=ES&ceid=ES%3Aes","categoria":"deportes"},
    {"medio":"Olé","url":"https://www.ole.com.ar/rss/ultimas-noticias/","categoria":"argentina"},
    {"medio":"Liga MX","url":"https://e00-us-marca.uecdn.es/rss/soccer/liga-mx.xml","categoria":"ligamx"},
    {"medio":"BBC Sport · Deportes","idioma":"en","url":"https://feeds.bbci.co.uk/sport/rss.xml","categoria":"deportes"},
    {"medio":"BBC Sport · Baloncesto","idioma":"en","url":"https://feeds.bbci.co.uk/sport/basketball/rss.xml","categoria":"baloncesto"},
    {"medio":"Eurohoops","idioma":"en","url":"https://www.eurohoops.net/en/feed/","categoria":"baloncesto"},
    {"medio":"Fabrizio Romano (YouTube)","idioma":"en","url":"https://www.youtube.com/feeds/videos.xml?channel_id=UCX1em-uaFMS02Rrk_Bowyng","categoria":"fichajes"},
    {"medio":"Jijantes / Gerard Romero (YouTube)","url":"https://www.youtube.com/feeds/videos.xml?channel_id=UC0Cbaofl1u2ZSCUjZ9yy-wg","categoria":"general"}
]


# Resolución limitada y cacheada de enlaces de Google News.
# El presupuesto total no sube (12 por ejecución, no se martillea a
# Google), pero se reparte con prioridad de baloncesto: antes las
# fuentes se procesaban en orden de lista, las 11 de fútbol con
# Google News gastaban las 12 resoluciones y NBA/ACB (posiciones
# 21-29) se quedaban siempre con el enlace indirecto, así que
# motivo_no_resumible las descartaba y tampoco se les buscaba foto
# (2026-12-19: NBA 0/6 y ACB 0/6 con resumen y con imagen, frente a
# Euroliga/Eurohoops 6/6 por traer enlace directo).
ENLACES_RESUELTOS_GOOGLE = {}
INTENTOS_RESOLUCION_GOOGLE = {}


def clave_cache_google(enlace):
    """Clave corta de la caché de enlaces Google: hash del id de artículo.

    La clave histórica era la URL entera de Google News (media de
    381 caracteres de token opaco e incompresible): con 500 entradas
    ocupaba 247 KB de los 334 KB de noticias.json (137 KB de los
    156 KB gzip) que descargan portada y marcadores, sin que el
    frontend la use nunca. Con hash de 16 hex el archivo baja a
    ~152 KB (~39 KB gzip) y la caché sigue acertando igual, incluso
    si cambia el parámetro ?oc= o el host www/news."""
    coincidencia = re.search(r"/(?:rss/)?articles/([^/?]+)",
                             urlparse(str(enlace)).path)
    base = coincidencia.group(1) if coincidencia else str(enlace)
    return hashlib.sha256(base.encode("utf-8")).hexdigest()[:16]


def compactar_cache_google(mapa):
    """Migra claves históricas (URL entera) a hash; las ya cortas quedan."""
    if not isinstance(mapa, dict):
        return {}
    compacta = {}
    for clave, valor in mapa.items():
        clave = str(clave)
        if not re.fullmatch(r"[0-9a-f]{16}", clave):
            clave = clave_cache_google(clave)
        compacta[clave] = valor
    return compacta


RESOLUCIONES_GOOGLE_ESTA_EJECUCION = 0
RESOLUCIONES_POR_CATEGORIA = {}
MAX_RESOLUCIONES_GOOGLE_POR_EJECUCION = 12
# Tope de baloncesto dentro del total: garantiza hueco al resto.
# 6 (antes 8, antes 10): el 2026-12-19 23:49 UTC NBA 7, ACB 12
# y Euroliga 7 ya iban con resumen y foto salvo el directo NBA,
# pero Champions seguía 0/100 (27 candidatas vía Google sin
# resolver: el fútbol solo tenía >=4 resoluciones y se gastaban
# en Ligue 1/Europa/Serie A/Bundesliga). Con 6, el fútbol pasa
# a >=6 y Champions entra en la rotación sin subir el total.
# Con NBA/ACB/Euroliga ya en 6/6, 9/9 y 6/6 con
# resumen y foto (2026-12-19 22:00 UTC, tras #193) y la caché de
# resueltos en 500 enlaces, el baloncesto no necesita 10 de 12;
# el fútbol pasa de >=2 a >=4 resoluciones por ejecución, que es
# lo que le faltaba al panel Ligue 1 (3 indirectos sin resolver
# pasada tras pasada porque los 2 huecos se gastaban en paneles
# más recientes). El total no sube: no se martillea más a Google.
MAX_RESOLUCIONES_BALONCESTO = 6
# Tope por liga: NBA, ACB y Euroliga (fuentes Google News desde
# #153) no pueden comerse el hueco entre ellas; con el cupo de
# portada en 6-7 por liga, 4 por liga y 10 de baloncesto (total
# 12 igual, fútbol conserva al menos 2) limpia el atraso Euroliga
# de 6 indirectos en dos pasadas y luego manda la caché
# (2026-12-19 20:01 UTC: Euroliga 3/6 indirectos tras la 1ª pasada).
MAX_RESOLUCIONES_POR_CATEGORIA_BALONCESTO = 4
CATEGORIAS_BALONCESTO = ("nba", "acb", "euroliga", "baloncesto")


def es_categoria_baloncesto(categoria):
    return str(categoria or "").lower() in CATEGORIAS_BALONCESTO


def puede_resolver_google(categoria):
    """Si queda presupuesto de resolución para esta categoría."""
    if RESOLUCIONES_GOOGLE_ESTA_EJECUCION >= MAX_RESOLUCIONES_GOOGLE_POR_EJECUCION:
        return False
    if es_categoria_baloncesto(categoria):
        de_baloncesto = sum(
            RESOLUCIONES_POR_CATEGORIA.get(c, 0)
            for c in CATEGORIAS_BALONCESTO)
        if de_baloncesto >= MAX_RESOLUCIONES_BALONCESTO:
            return False
        if RESOLUCIONES_POR_CATEGORIA.get(categoria, 0) \
                >= MAX_RESOLUCIONES_POR_CATEGORIA_BALONCESTO:
            return False
    return True


def ordenar_candidatas(candidatas):
    """Orden de proceso: baloncesto primero, y dentro de cada grupo
    la más reciente primero.

    Antes mandaba el orden de FUENTES y, dentro de cada fuente, el
    orden del feed: el presupuesto de resolución se gastaba en la
    primera fuente de fútbol y, en baloncesto, en la lista entera de
    ESPN antes de llegar a MARCA/Mundo Deportivo, que son las que
    acaban en el cupo NBA/ACB de portada. Por fecha, las que se
    resuelven son las que la portada va a enseñar. No cambia
    categorías ni cupos: solo el orden en que se procesan.
    """
    ordenadas = sorted(
        candidatas, key=lambda c: str(c.get("fecha") or ""), reverse=True)
    # Paneles de portada con cupo garantizado (Champions/Premier/
    # Serie A/Bundesliga/Ligue 1/Europa League/Conference) antes que
    # el resto del fútbol: el presupuesto de resolución de Google
    # que sobra tras el baloncesto (>=2) se gastaba en la noticia
    # de LaLiga más reciente vía Google, que suele duplicar a AS/
    # MARCA directos, mientras el panel Ligue 1 quedaba reservado
    # con 3 enlaces indirectos de beIN/DAZN sin resumen ni foto
    # posibles (0/3 y 0/3 el 2026-12-19 21:53 UTC). Resolver
    # primero lo que seguro entra en portada sube ambas coberturas
    # sin subir el presupuesto total.
    # Dentro de los paneles, primero las competiciones con menos
    # fuentes directas en español (Ligue 1/Europa League/Conference
    # llegan casi solo vía Google News de beIN/DAZN; Premier/
    # Champions también entran por AS/MARCA/MD directos): por fecha
    # a secas, los huecos de resolución se los llevaban siempre
    # Champions/Premier recientes y Ligue 1 quedaba 0/3 en resumen
    # y foto (2026-12-19 22:00 UTC).
    # Champions sube al grupo 2 (2026-12-20 00:00 UTC: seguía
    # 0/100 tras bajar el tope de baloncesto, porque Ligue 1/
    # Europa/Serie A/Bundesliga consumían las >=6 resoluciones
    # del fútbol antes de llegar a su grupo; Premier se queda
    # en el 3 porque su panel ya entra 3/3 con foto y resumen
    # vía beIN directo).
    paneles = {"ligue1": 1, "europa-league": 1, "conference": 1,
               "seriea": 2, "bundesliga": 2, "champions": 2,
               "premier": 3}
    def _grupo(candidata):
        if es_categoria_baloncesto(candidata.get("categoria")):
            return 0
        return paneles.get(
            str(candidata.get("categoria") or "").lower(), 4)
    ordenadas.sort(key=_grupo)
    return ordenadas


def es_noticia_baloncesto(noticia):
    """NBA, ACB y Euroliga (competición «baloncesto») de la portada."""
    return (str(noticia.get("competicion", "")).lower()
            in ("nba", "acb", "baloncesto", "euroliga")
            or str(noticia.get("deporte", "")).lower()
            in ("baloncesto", "nba"))


def baloncesto_por_competicion(noticias):
    """Diagnóstico honesto NBA/ACB/Euroliga: resumen y foto por liga.

    Espejo de la misma función en generar_resumenes_ia.py para que
    el diagnóstico no diverja entre recolector y generador.
    """
    resultado = {}
    for competicion in ("nba", "acb", "euroliga", "baloncesto"):
        de_la_liga = [
            n for n in noticias
            if str(n.get("competicion", "")).lower() == competicion]
        resultado[competicion] = {
            "total": len(de_la_liga),
            "con_resumen_propio": sum(
                1 for n in de_la_liga if n.get("resumen_propio")),
            "con_imagen": sum(1 for n in de_la_liga if n.get("imagen")),
            "enlace_indirecto": sum(
                1 for n in de_la_liga
                if "news.google." in (n.get("enlace") or "")),
        }
    return resultado


def limpiar_resumen(entrada):
    """Extrae una sinopsis breve del texto descriptivo incluido en el RSS."""
    bloques = []
    for campo in ("summary", "description", "content"):
        valor = entrada.get(campo, "")
        if isinstance(valor, list):
            bloques.extend(
                elemento.get("value", "")
                for elemento in valor if isinstance(elemento, dict)
            )
        elif isinstance(valor, str):
            bloques.append(valor)

    for bloque in bloques:
        texto = re.sub(r"<[^>]+>", " ", bloque)
        texto = re.sub(r"https?://\S+", "", texto)
        texto = re.sub(r"\s+", " ", texto)
        texto = __import__("html").unescape(texto).strip(" -|·")
        if len(texto) >= 55:
            if len(texto) > 520:
                corte = texto.rfind(" ", 0, 500)
                texto = texto[:corte if corte > 300 else 500].rstrip(" ,;:-") + "…"
            return texto
    return ""


def tipo_contenido_noticia(enlace, titulo, es_fichajes=False):
    """Tipo honesto de la tarjeta: un vídeo o un enlace indirecto
    de Google News sin resolver no es «noticia» (2026-12-21: 2
    /videos/ de AS/SPORT y 2 news.google.com entraban como
    noticia, sin resumen posible, y el diagnóstico los mezclaba
    con las piezas resumibles). El mercado manda si es fichajes.
    """
    enlace = (enlace or "").lower()
    if es_fichajes:
        return "mercado_fichajes"
    if "news.google." in enlace:
        return "enlace_indirecto"
    if "youtube." in enlace or "youtu.be" in enlace or any(
            x in enlace for x in ("/videos/", "/video/", "/watch/",
                                  "/articles-video/")):
        return "video"
    if any(x in enlace for x in ("/galeria", "/fotos/", "/multimedia/",
                                 "/fotorrelato", "/fotogaleria",
                                 "/galerias/")):
        return "galeria"
    return "noticia"


def clave_titulo(titulo):
    """Normaliza titulares para detectar duplicados entre medios."""
    import unicodedata
    texto = unicodedata.normalize("NFKD", (titulo or "").lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    texto = re.sub(r"\b(ultima hora|en directo|video|vídeo|oficial)\b", " ", texto)
    return re.sub(r"[^a-z0-9]+", " ", texto).strip()


def enlace_canonico(enlace):
    """URL comparable: sin parámetros de seguimiento ni fragmento."""
    from urllib.parse import parse_qsl, urlencode, urlunparse
    partes = urlparse(enlace or "")
    consulta = urlencode([
        (k, v) for k, v in parse_qsl(partes.query)
        if not k.lower().startswith("utm_") and k.lower() not in ("fbclid", "gclid", "ref")
    ])
    return urlunparse((partes.scheme.lower(), partes.netloc.lower(),
                       partes.path.rstrip("/") or "/", "", consulta, ""))


def motivo_no_resumible(enlace, titulo):
    """Espejo EXACTO de motivo_no_resumible() en generar_resumenes_ia.py.

    Si divergen, el diagnóstico de noticias.json deja de cuadrar entre
    el recolector y el generador (pasó: 32 pendientes resumibles aquí
    frente a 25 allí por no contar los directos «live» ni youtu.be).
    """
    enlace = (enlace or "").lower()
    titulo = (titulo or "").lower()
    if not enlace:
        return "sin_enlace"
    if "news.google." in enlace or "youtube." in enlace or "youtu.be" in enlace:
        return "enlace_indirecto"
    if any(x in enlace for x in ("/videos/", "/video/", "/galeria", "/fotos/",
                                 "/watch/", "/multimedia/", "/articles-video/",
                                 "/fotorrelato",
                                 "/fotogaleria", "/galerias/")):
        return "video_o_galeria"
    # «Las imágenes del Osasuna-Villarreal» (MD) y el fotorrelato de AS
    # gastaban cuota IA y salían sin_texto el 2026-12-19: son galerías
    # aunque el titular no diga «mejores fotos».
    if titulo.lstrip().startswith(("las imágenes del", "las imágenes de",
                                   "las imagenes del", "las imagenes de",
                                   "las fotos del", "las fotos de",
                                   "el fotorrelato", "fotorrelato")):
        return "video_o_galeria"
    if any(x in enlace for x in ("/estadisticas", "/resultados", "/clasificacion", "/calendario", "/home/", "/standings/", "/stats/", "/season/", "/round/")):
        return "pagina_de_datos"
    # Espejo del recolector: dongqiudi (All Football) fuera entero
    # y 1x1/notas «al descanso» caducados no consumen cuota IA.
    if "dongqiudi.com" in enlace:
        return "pagina_de_datos"
    # Plantillas y servicio colados como noticia (top-100 del
    # 2026-12-21 20:18 UTC, sin resumen propio): crónica/jugadas
    # plantilla de ESPN Deportes (/cronica/_/juegoId, /jugadas/_/
    # juegoId, «Resumen del partido Warriors 116-101 Bucks» y
    # «Relato Suns 105-96 Grizzlies»), ficha de alineaciones de
    # Eurosport (live-lineup, «NK Celje - NEC Convocatoria &
    # Alineación»), guía de TV de DAZN («Programación DAZN
    # España: Guía de TV y qué ver hoy», cupo Champions) y promo
    # de programa («Sigue en directo el programa Colgados del
    # Aro», cupo ACB). No son piezas: fuera en la ingesta y sin
    # gastar cuota IA. Una crónica con titular propio no cae:
    # se exige la ruta plantilla o la fórmula de servicio.
    if any(x in enlace for x in ("/cronica/_/juegoid",
                                  "/jugadas/_/juegoid",
                                  "live-lineup", "live-line")):
        return "pagina_de_datos"
    if "guía de tv" in titulo or "guia de tv" in titulo or \
            ("programación" in titulo and "qué ver hoy" in titulo) or \
            ("programacion" in titulo and "que ver hoy" in titulo):
        return "pagina_de_datos"
    # Servicio colado tras #314 (top-100 2026-12-26 11:22 UTC):
    # ficha plantilla de equipo de Footboom («Greystones United:
    # partidos, resultados y plantilla», /football/team/, sin foto,
    # cupo Europa League x2), agenda de Olé («Partidos de HOY...:
    # horario y por dónde ver fútbol en vivo», /agenda-deportiva/)
    # y guía de TV de La Vanguardia («... hoy en TV: horarios y
    # canales», /deportes-hoy/). No son piezas. Una noticia sobre
    # derechos de TV o sobre la plantilla de un equipo no cae:
    # se exige la ruta plantilla o la fórmula de servicio.
    # Ficha de partido futuro Footboom (/football/game/...2027,
    # «CE Europa vs Real Madrid B en vivo: alineaciones y stats»)
    # y líderes plantilla ACB (/lideres/detalle) ocupaban Europa
    # League/ACB sin resumen el 2026-12-26: plantillas, no piezas.
    if "/football/game/" in enlace or "/lideres/detalle" in enlace or \
            "alineaciones y stats" in titulo or \
            titulo.lstrip().startswith(("líderes históricos en puntos",
                                       "lideres historicos en puntos")):
        return "pagina_de_datos"
    if "/football/team/" in enlace or \
            "partidos, resultados y plantilla" in titulo or \
            "resultados y plantilla" in titulo:
        return "pagina_de_datos"
    if "/agenda-deportiva/" in enlace or "/deportes-hoy/" in enlace or \
            "horario y por dónde ver" in titulo or \
            "horario y por donde ver" in titulo or \
            ("hoy en tv" in titulo and ("horarios" in titulo
                                        or "canales" in titulo)):
        return "pagina_de_datos"
    if "en directo el programa" in titulo or \
            "en vivo el programa" in titulo:
        return "pagina_de_datos"
    # Espejo de titulo_es_pagina_datos: horarios de cantera y
    # ficha «X vs Y» pelada no gastan cuota IA (2026-12-26).
    if titulo.lstrip().startswith(("horarios del ", "horarios de la ",
                                   "horarios de los ", "horario del ",
                                   "horario de la ")) and any(
            x in titulo for x in ("torneo", "infantil", "juvenil",
                                  "cadete", "cantera", "futures")):
        return "pagina_de_datos"
    _partes = titulo.strip().replace(" vs. ", " vs ").split(" vs ")
    if len(_partes) == 2 and all(
            2 <= len(x) <= 40 and ":" not in x and "?" not in x
            and "¿" not in x for x in _partes):
        return "pagina_de_datos"
    if "convocatoria & alineación" in titulo or \
            "convocatoria y alineación" in titulo or \
            "convocatoria & alineacion" in titulo or \
            "convocatoria y alineacion" in titulo:
        return "pagina_de_datos"
    if "al descanso" in titulo and ("1x1" in titulo
                                    or "notas" in titulo):
        return "pagina_de_datos"
    # 1x1 / uno por uno final: es una lista de notas por jugador,
    # no una crónica; el resumen automático inventaba hechos
    # (2026-12-20 01:03 UTC: «el portero Cubarsí... expulsado»
    # y Ter Stegen/Olmo/Gordon en el Barça-Real Sociedad). La
    # pieza sigue en el top-100 con su foto y enlace, pero no
    # se resume ni se reutiliza el resumen ya guardado.
    # Promo de otro fantasy («La Superpica de Biwenger», AS),
    # encuesta-votación del medio («Encuesta Olé: ...») y
    # fútbol regional catalán (Primera Catalana/Lliga Elit de
    # MD, 3 de las 14 «general» el 2026-12-20) no son noticias
    # para la portada nacional: fuera en la ingesta.
    if "1x1" in titulo or "uno por uno" in titulo:
        return "pagina_de_datos"
    # «Watch Chelsea - Aston Villa Live Stream Online | DAZN
    # ES» (dazn.com/en-ES/home/..., 2026-12-20 01:19 UTC):
    # página de streaming en inglés, sin foto ni resumen,
    # ocupaba hueco Premier en móvil. No es una noticia.
    if "live stream" in titulo:
        return "pagina_de_datos"
    # Corazón/política de grada, no deporte: «Bebé y boda
    # para dos estrellas del baloncesto mundial» (MARCA, cupo
    # NBA) y «El Spotify Camp Nou recibe a Márquez con
    # silbidos y a Puigdemont, con aplausos» (AS, LaLiga)
    # ocupaban hueco del top-100 el 2026-12-20 01:28 UTC.
    if "bebé y boda" in titulo or "bebe y boda" in titulo \
            or ("con silbidos" in titulo
                and "con aplausos" in titulo):
        return "pagina_de_datos"
    if "biwenger" in titulo or "biwenger" in enlace \
            or "superpica" in titulo:
        return "pagina_de_datos"
    _enc = titulo.lstrip()
    if _enc.startswith("encuesta ") and ":" in _enc[:30]:
        return "pagina_de_datos"
    if "/futbol-catala/" in enlace or "primera catalana" in titulo \
            or "lliga elit" in titulo:
        return "pagina_de_datos"
    # Espejo: ficha de estadísticas /statistics (FC Bayern
    # /matches/.../statistics) y servicio «resultados en vivo y
    # calendario» (365Scores) no son piezas resumibles.
    if "/statistics" in enlace:
        return "pagina_de_datos"
    if "resultados en vivo" in titulo and (
            "calendario" in titulo or "tablas" in titulo):
        return "pagina_de_datos"
    # «Clasificación: El Madrid se mantiene a ocho puntos...»
    # (Eurosport, 2026-12-19 21:22 UTC, sin foto ni resumen) y
    # «Portada MD Gipuzkoa 20 de diciembre» (MD, con foto de la
    # portada impresa y sin resumen) son páginas de servicio del
    # medio, no piezas: ocupaban hueco del top-100 y de LaLiga.
    _tp = titulo.lstrip()
    if _tp.startswith(("clasificación:", "clasificacion:",
                       "clasificación de ", "clasificacion de ")):
        return "pagina_de_datos"
    if _tp.startswith(("portada ", "la portada ")) and (
            " de hoy" in _tp or any(
                str(_dia) + " de " + _mes in _tp
                for _dia in range(1, 32) for _mes in (
                    "enero", "febrero", "marzo", "abril", "mayo",
                    "junio", "julio", "agosto", "septiembre",
                    "octubre", "noviembre", "diciembre"))):
        return "pagina_de_datos"
    # Ficha de partido («AC Milan - Como, Resultado, Info del
    # Partido», Forza Football /match/, 2026-12-19 15:44 UTC):
    # sin foto ni resumen ocupaba hueco del cupo Serie A porque
    # contaba como resumible. Una URL /match/ es la ficha, no
    # una crónica, y «info del partido» lo anuncia en el titular.
    if "/match/" in enlace or "info del partido" in titulo:
        return "pagina_de_datos"
    if any(x in titulo for x in ("tabla de posiciones",
                                  "clasificación y puntos",
                                  "clasificacion y puntos",
                                  "partidos y tablas",
                                  "resultados, partidos y tablas")):
        return "pagina_de_datos"
    # «Así está la clasificación de LaLiga... tras los resultados de
    # la jornada 17» (La Vanguardia vía Google, 2026-12-19 22:00 UTC)
    # es la página de servicio de la tabla, no una crónica: sin foto
    # ni resumen posible ocupaba hueco de LaLiga en el top-100.
    if titulo.lstrip().startswith(("así está la clasificación",
                                   "asi esta la clasificacion",
                                   "así queda la clasificación",
                                   "asi queda la clasificacion",
                                   "así va la clasificación",
                                   "asi va la clasificacion",
                                   "cómo queda la clasificación",
                                   "como queda la clasificacion")):
        return "pagina_de_datos"

    # Página-sección paginada («Euroleague», eurohoops.net/es/
    # euroleague-es/page/1437/, 2026-12-19 23:07 CET): el RSS la
    # colaba como noticia de Euroliga y el generador le pegó el
    # resumen de otra pieza (Abalde). Una URL /page/N/ es un
    # listado, nunca un artículo.
    # Sin re: esta función se extrae suelta en tests (espejo).
    _partes = enlace.split("/")
    if any(p in ("page", "pagina") and i + 1 < len(_partes)
           and _partes[i + 1].split("?")[0].isdigit()
           for i, p in enumerate(_partes)):
        return "pagina_de_datos"
    # Página de servicio de jornada («Jornada 17 de la Liga:
    # horarios, resultados de los partidos y resumen», EL PAÍS
    # 2026-12-19): se actualiza en vivo, el resumen generado
    # caduca en horas y llegó a afirmar resultados contrarios.
    if "horarios, resultados" in titulo or \
            "horarios y resultados" in titulo or \
            "resultados y horarios" in titulo:
        return "pagina_de_datos"
    # Índice genérico de partido («Noticias Barcelona - Real
    # Sociedad: La Liga - Fútbol», Eurosport vía Google,
    # 2026-12-19): sin foto ni resumen posibles ocupaba hueco
    # de LaLiga. «Noticias del Barça: ...» sí puede ser noticia.
    _t = titulo.lstrip()
    if _t.startswith("noticias ") and " - " in _t and \
            ":" in _t.split(" - ", 1)[1]:
        return "pagina_de_datos"
    if "estadísticas de goles" in titulo or \
            "estadisticas de goles" in titulo:
        if any(x in titulo for x in ("ambos anotan", "arco en cero",
                                      "más de 2.5", "mas de 2.5",
                                      "over 2.5")):
            return "pagina_de_datos"

    # Galerías y páginas de servicio se anuncian en el titular aunque
    # la URL no lleve /galeria: «las mejores fotos de la goleada» y
    # «a qué hora es... dónde ver» gastaban cuota IA y salían
    # sin_texto (2026-12-19, 2 galerías MD + 2 horarios en el top-100).
    if any(x in titulo for x in ("mejores fotos", "mejores imágenes",
                                  "mejores imagenes", "fotogalería",
                                  "fotogaleria", "en imágenes",
                                  "en imagenes", "galería de fotos",
                                  "galeria de fotos")):
        return "video_o_galeria"
    if any(x in titulo for x in ("a qué hora es", "a que hora es",
                                  "horario y dónde ver",
                                  "horario y donde ver", "dónde ver el",
                                  "donde ver el", "dónde ver hoy",
                                  "donde ver hoy")):
        return "pagina_de_datos"
    if "en directo" in titulo or "en vivo" in titulo \
            or "minuto a minuto" in titulo \
            or titulo.lstrip().startswith("directo") \
            or titulo.lstrip().startswith("live") \
            or "live blog" in titulo \
            or titulo.rstrip().endswith("live"):
        return "directo_en_vivo"
    if any(x in enlace for x in ("/live/", "minuto-a-minuto",
                                 "liveblog", "live-blog")):
        return "directo_en_vivo"
    return ""



def resumen_es_previa_caducada(titulo, resumen):
    """Resumen de previa bajo un titular que ya trae el resultado.

    «Barcelona 3-0 Real Sociedad: resumen, goles y resultado» salió
    con «El Barcelona de Flick recibe hoy a la Real Sociedad...»
    (2026-12-19 23:42 CET): el directo de AS se resumió antes del
    partido y el resumen se reutilizaba por URL para siempre.
    Solo cae si el titular anuncia marcador/crónica final Y el
    resumen habla en clave de previa; una previa legítima (titular
    sin resultado) no se toca.
    """
    titulo = (titulo or "").lower()
    resumen = (resumen or "").lower()
    if not resumen:
        return False
    titular_final = bool(
        re.search(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b", titulo)
        or "resumen, goles" in titulo or "resumen y goles" in titulo)
    if not titular_final:
        return False
    return any(x in resumen for x in (
        "recibe hoy", "recibirá", "se enfrenta hoy", "se enfrentará",
        "buscará", "intentará", "llega a la cita", "antes del partido",
        "en la previa", "previa del partido", "esta noche se",
        "hoy a las", "quiere igualar su", "con la intención de igualar"))

# Directos y vídeos del mismo partido en varios medios (2026-12-19:
# Liverpool-Tottenham x3, Milan-Como x3, Burgos-Girona x2...) ocupaban
# huecos del top-100 sin resumen posible y desplazaban noticias
# resumibles. Se conserva uno por partido: el que tenga resumen
# propio, si no el que tenga foto y si no el más reciente.
_TOKENS_RUIDO_PARTIDO = {
    "en", "directo", "vivo", "hoy", "live", "blog", "minuto", "ac",
    "fc", "cf", "cd", "ud", "rcd", "sd", "rb", "de", "del", "la", "el",
    "los", "las", "the", "highlights", "melhores", "momentos",
    "resumen", "goles", "resultado", "resultados", "partido",
    "ante", "contra", "imagenes", "fotos", "horario", "donde",
    "ver", "tv", "liga", "endesa",
}



def tokens_partido(titulo):
    """Conjunto de palabras de los dos equipos si el titular es un
    enfrentamiento («X - Y», «X vs Y», «X 4 x 1 Y»); si no, vacío."""
    texto = unicodedata.normalize("NFKD", (titulo or "").lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    texto = texto.replace("_", " ")
    texto = re.sub(r"^(live blog|directo|en directo)\s*:\s*", "", texto)
    # Marcador pegado entre equipos («Barcelona 3-0 Real Sociedad:
    # resumen, goles...», AS 2026-12-19): el patrón con espacios
    # alrededor del guion no lo cazaba y el mismo partido entraba
    # tres veces (crónica + vídeo de goles + galería). El marcador
    # inicial («3-0: Exhibición...») no tiene equipo delante y no
    # casa: exige palabra antes del marcador.
    # «Tenerife-Oviedo, en directo» (AS) contra «Tenerife - Real
    # Oviedo, en directo» (MD) en el mismo top-100 del
    # 2026-12-20: el guion sin espacios no casaba y el directo
    # entraba dos veces. Se admite X-Y pegado entre letras; los
    # tokens resultantes son los mismos nombres de equipo.
    coincidencia = re.search(
        r"(.+?)(?:\s+(?:\d{1,3}\s*[-–]\s*\d{1,3}|-|vs\.?|v|"
        r"\d+\s*x\s*\d+)\s+|(?<=[a-z])[-–](?=[a-z]))(.+?)"
        r"(?:,|:|\|| en directo| en vivo| hoy\b| live\b| minuto"
        r"| por el\b| por la\b|\(|$)",
        texto)
    if not coincidencia:
        return frozenset()
    tokens = set()
    for parte in coincidencia.groups():
        for palabra in re.findall(r"[a-z]+", parte):
            # El mismo club con dos nombres en titulares del mismo
            # partido («Barça - Real Sociedad, en imágenes» MD y
            # «Resumen y goles del FC Barcelona vs. Real Sociedad»
            # AS no compartían tokens). Local: la función se extrae
            # suelta en tests (test_contenido_129).
            palabra = {"barca": "barcelona",
                       "atleti": "atletico"}.get(palabra, palabra)
            if len(palabra) > 2 and palabra not in _TOKENS_RUIDO_PARTIDO:
                tokens.add(palabra)
    # Sin al menos dos palabras de equipo no hay enfrentamiento fiable
    # («Barça - Patri: acuerdo...» es una renovación, no un partido).
    return frozenset(tokens) if len(tokens) >= 2 else frozenset()


def deduplicar_directos(noticias):
    """Quita directos/vídeos repetidos del mismo partido (12 h).
    Devuelve (noticias, descartadas)."""
    grupos = []  # lista de listas de índices
    for indice, noticia in enumerate(noticias):
        # Directo/vídeo se detecta por titular/URL, no por
        # motivo_no_resumible: ese devuelve «enlace_indirecto» antes
        # que «directo_en_vivo» y el directo de Google News escapaba
        # de la deduplicación (Almería-Valladolid x2 en el top-100
        # del 2026-12-19 20:48 UTC, AS + MARCA vía Google). El
        # «resumen, goles y resultado» del mismo partido tampoco
        # entraba (Real Sociedad B-Córdoba x2: resumen + directo).
        titulo = (noticia.get("titulo", "") or "").lower()
        enlace = (noticia.get("enlace", "") or "").lower()
        es_directo_o_video = (
            "en directo" in titulo or "en vivo" in titulo
            or "minuto a minuto" in titulo
            or titulo.lstrip().startswith(("directo", "live"))
            or "live blog" in titulo
            or "mejores fotos" in titulo or "mejores imágenes" in titulo
            or "mejores imagenes" in titulo
            or "en imágenes" in titulo or "en imagenes" in titulo
            or "resumen, goles" in titulo or "resumen y goles" in titulo
            # «X - Y: horario y dónde ver» x2 del mismo partido
            # (Zaragoza-Real Madrid y Bilbao-Barcelona, ACB
            # 2026-12-20): pieza de servicio repetida, un hueco.
            or "horario y dónde ver" in titulo
            or "horario y donde ver" in titulo
            or "horario, tv y dónde ver" in titulo
            or "horario, tv y donde ver" in titulo
            or "highlights" in titulo or "melhores momentos" in titulo
            or any(x in enlace for x in ("/videos/", "/video/", "/galeria",
                                         "/fotos/", "/watch/", "/live/",
                                         "minuto-a-minuto", "en-directo",
                                         "liveblog", "live-blog")))
        tokens = tokens_partido(noticia.get("titulo", "")) \
            if es_directo_o_video else frozenset()
        noticia["_tokens_partido"] = tokens
        if not tokens:
            continue
        try:
            fecha = datetime.fromisoformat(
                str(noticia.get("fecha", "")).replace("Z", "+00:00"))
        except ValueError:
            continue
        for grupo in grupos:
            representante = noticias[grupo[0]]
            otros = representante["_tokens_partido"]
            if not (tokens <= otros or otros <= tokens):
                continue
            try:
                fecha_otra = datetime.fromisoformat(
                    str(representante.get("fecha", "")).replace("Z", "+00:00"))
            except ValueError:
                continue
            if abs((fecha - fecha_otra).total_seconds()) <= 12 * 3600:
                grupo.append(indice)
                break
        else:
            grupos.append([indice])
    descartar = set()
    for grupo in grupos:
        if len(grupo) < 2:
            continue
        # Manda resumen propio, luego foto, luego el más reciente
        # (la lista ya viene ordenada por fecha descendente).
        mejor = max(grupo, key=lambda i: (
            bool(noticias[i].get("resumen_propio")),
            bool(noticias[i].get("imagen")), -i))
        descartar.update(i for i in grupo if i != mejor)
    resultado = []
    for indice, noticia in enumerate(noticias):
        noticia.pop("_tokens_partido", None)
        if indice not in descartar:
            resultado.append(noticia)
    return resultado, len(descartar)



_TOKENS_RUIDO_TITULO = {
    "el", "la", "los", "las", "de", "del", "en", "y", "a", "con",
    "por", "para", "un", "una", "su", "se", "que", "es", "al", "lo",
    "como", "tras", "ante", "desde", "hasta", "este", "esta",
}


def _tokens_titulo(titulo):
    texto = unicodedata.normalize("NFKD", (titulo or "").lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    return {w for w in re.findall(r"[a-z0-9]+", texto)
            if len(w) > 2 and w not in _TOKENS_RUIDO_TITULO}


def deduplicar_casi_identicas(noticias, umbral=0.75, horas=48):
    """Quita la misma noticia contada con titular casi idéntico.

    El dedup exacto dejaba pasar «El Unicaja iguala el récord
    histórico de triples en la Liga Endesa» + «El Unicaja iguala
    el récord de triples de la Liga Endesa» y «Chacho Coudet,
    nuevo entrenador del Elche» + «Coudet, nuevo entrenador del
    Elche» en el mismo top-100 (2026-12-19 23:5x CET): dos huecos
    para un hecho. Jaccard de tokens >= 0,75 en 48 h; se queda la
    tarjeta con resumen, luego foto, luego la más reciente. El
    «1x1» de cada equipo no cae: son piezas distintas aunque
    compartan tokens («1x1 del Barça ante la Real» / «1x1 de la
    Real ante el Barça»).
    """
    descartar = set()
    tokens = [_tokens_titulo(n.get("titulo")) for n in noticias]
    # Mismo hecho con titular distinto (2026-12-19 23:49 UTC en
    # el top-100: «T.J. Warren se desvincula del Paris
    # Basketball» + «TJ Warren deja Paris Basketball», «La UEFA
    # sanciona al Marsella...» + «La UEFA impone una dura
    # sanción al Olympique de Marsella», récord de triples del
    # Unicaja x2 y vacaciones de Lamine en Dubai x2): Jaccard
    # no llega a 0,75 porque cada medio añade su ángulo. Con
    # raíces de 6 letras, contención >=0,5 del titular corto y
    # >=3 raíces compartidas con contenido (no solo «goles/
    # league/premier/todos» de los vídeos de goles de partidos
    # distintos) es el mismo hecho. Guardas: misma competición
    # (o una genérica: la sanción UEFA de Europa League y la
    # de la DNCG en Ligue 1 son sanciones distintas), no 1x1
    # contra 1x1, no crónica con marcador contra jugada suelta
    # del mismo partido («Barcelona 3-0 Real Sociedad: resumen»
    # + «El patadón de Gerard Martín...») y no dos jugadas
    # distintas (atajada de Cardozo + primer gol de Driussi en
    # el Belgrano-River comparten equipos y jugador).
    _GENERICAS = {"goles", "todos", "league", "premie", "resumen",
                  "result", "partid", "direct", "video", "fotos",
                  "imagen", "hoy", "vivo", "minuto"}
    _JUGADA = {"gol", "atajad", "parada", "patado", "expuls",
               "penalt", "remont", "doblet", "hattri"}
    # Ángulo nuevo sobre el mismo hecho («Joan García, KO por
    # una fractura nasal» + «Joan Garcia apunta a fractura
    # nasal: cambio y entra Livakovic», test_contenido_209):
    # el segundo aporta sustituto/duda/hospital y no cae.
    _ANGULO = {"apunta", "entra", "cambio", "hospit", "peligr",
               "duda", "pendie", "mascar"}
    # Sin raíz de evento compartida no hay mismo hecho: aplicado
    # a todo el pool (~900 candidatas), la contención a secas
    # fusionaba noticias distintas del mismo club y el fútbol
    # caía de 72 a 30 en el top-100 (medido en local el
    # 2026-12-20). «desvincula/deja/abandona» son el mismo
    # evento de salida con verbos distintos (Warren).
    _EVENTO = {"salida", "sancio", "record", "triple", "vacaci",
               "fichaj", "renova", "lesion", "fractu", "expuls",
               "dimite", "destit", "acuerd", "traspas", "cesion",
               "campeo", "clasif", "elimin", "renunc", "retira",
               # MVP de jornada x2 (Chris Jones, Euroliga
               # 2026-12-20 01:28 UTC) y hat-trick x2 (Arnu)
               # son el mismo hecho con ángulo distinto.
               "mvp", "hattri", "puntos"}
    _SINONIMOS = {"desvin": "salida", "deja": "salida",
                  "abando": "salida", "sale": "salida",
                  # Continuidad = renovación a efectos de
                  # mismo hecho («Gregor Glas seguirá…» +
                  # «…continuará en el FIATC Girona hasta
                  # final de temporada», ACB x2 el
                  # 2026-12-20). «trick» es la raíz que deja
                  # «hat-trick» al tokenizar.
                  "seguir": "renova", "contin": "renova",
                  "renuev": "renova", "trick": "hattri",
                  # «Marsella jugará sus partidos en casa sin
                  # público en la Europa League» es la misma
                  # sanción UEFA que «La UEFA sanciona al
                  # Marsella: jugará sin público...» (2026-12-20
                  # 00:00 UTC, x2 en el top-100): sin público =
                  # sanción a puerta cerrada.
                  "public": "sancio",
                  # Fichaje contado como anuncio/oficial/regreso/
                  # llegada/firma (Scariolo-Hapoel x4 el
                  # 2026-12-20) y sanción como escándalo/castigo
                  # (Bucks x3): mismo evento, verbos distintos.
                  "anunci": "fichaj", "oficia": "fichaj",
                  "regres": "fichaj", "llegad": "fichaj",
                  "ficha": "fichaj", "fichad": "fichaj",
                  "contrat": "fichaj", "firma": "fichaj",
                  "firmar": "fichaj", "escand": "sancio",
                  "castig": "sancio", "puntaz": "puntos",
                  "anota": "puntos", "anoto": "puntos"}
    def _raices(titulo):
        texto = unicodedata.normalize("NFKD", (titulo or "").lower())
        texto = "".join(c for c in texto
                        if not unicodedata.combining(c))
        # Las cifras de 2+ dígitos se conservan: sin ellas la
        # hazaña compartida («48 puntos») no se reconocía.
        return {_SINONIMOS.get(w[:6], w[:6])
                for w in re.findall(r"[a-z0-9]+", texto)
                if (len(w) > 2 or w.isdigit())
                and w not in _TOKENS_RUIDO_TITULO}
    raices = [_raices(n.get("titulo")) for n in noticias]
    # Título + resumen propio ya guardado: la crónica con
    # marcador en el titular y la pieza de ángulo sin marcador
    # («1-3: Un hat-trick de Arnu funde al Almería» + «Arnu
    # ‘Schwarzenegger’ hace añicos al Almería», «115-98: El
    # festival de triples de Unicaja…» + «El Unicaja iguala el
    # récord histórico de triples…» y Lleida-Breogán 95-91 x2,
    # 2026-12-20 01:28 UTC) solo se reconocen como el mismo
    # partido cruzando el resumen, donde sí constan marcador,
    # equipos y evento en ambas. Sin resumen en las dos no se
    # usa esta vía: el titular solo ya tenía su regla.
    raices_completas = [
        _raices((n.get("titulo") or "") + " "
                + (n.get("resumen_propio") or ""))
        if n.get("resumen_propio") else set()
        for n in noticias]
    def _propios(texto):
        # Nombres propios (mayúscula inicial, no al abrir el
        # titular): «Mario Gila» en las dos piezas de su lesión
        # identifica el hecho aunque cada titular añada su
        # ángulo y la contención no llegue a 0,5.
        palabras = re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+", texto or "")
        propios = set()
        for pos, palabra in enumerate(palabras):
            # También la primera palabra: «Flagg mete 48...» y
            # «Scariolo regresa...» abren con el protagonista y
            # sin él no había nombre propio compartido. Una
            # palabra común al abrir solo cuenta si la otra
            # pieza la repite como propio y hay evento/cifra.
            if len(palabra) > 2 and palabra[0].isupper() \
                    and not palabra.isupper():
                limpio = unicodedata.normalize("NFKD", palabra.lower())
                limpio = "".join(c for c in limpio
                                 if not unicodedata.combining(c))
                if limpio not in _TOKENS_RUIDO_TITULO:
                    propios.add(limpio[:6])
        return propios
    propios = [_propios(n.get("titulo")) for n in noticias]
    propios_completos = [
        _propios((n.get("titulo") or "") + ". "
                 + (n.get("resumen_propio") or ""))
        if n.get("resumen_propio") else set()
        for n in noticias]

    def _citas(titulo):
        texto = unicodedata.normalize("NFKD", (titulo or "").lower())
        texto = "".join(c for c in texto
                        if not unicodedata.combining(c))
        citas = set()
        # Cita truncada sin cierre («Sekulic, antes del Clásico:
        # "Estos días... un cambio en el ambiente del equipo. Hay
        # más…» MD + «Sekulic: "Veo un cambio en el ambiente..."»
        # MARCA, x2 en el top-100 del 2026-12-26 19:49 UTC): el
        # RSS corta el titular y la comilla de cierre no llega;
        # la cita vale hasta el final del titular.
        for trozo in re.findall(r'["“«]([^"”»]{4,})(?:["”»]|$)',
                                texto):
            palabras = tuple(
                w for w in re.findall(r"[a-z0-9]+", trozo)
                if len(w) > 2 and w not in _TOKENS_RUIDO_TITULO)
            for k in range(len(palabras) - 1):
                citas.add(palabras[k:k + 2])
        return citas
    citas = [_citas(n.get("titulo")) for n in noticias]
    def _mismo_hecho(i, j):
        a, b = raices[i], raices[j]
        if not a or not b:
            return False
        compartidas = a & b
        # Misma crónica con el mismo marcador y un equipo en
        # común (ACB 2026-12-20: Lleida-Breogán 95-91 x2 y
        # Unicaja-Joventut 115-98 x2 en el top-100, cada medio
        # con su ángulo): el marcador exacto + equipo en la
        # misma competición y ventana es el mismo partido,
        # aunque la contención de raíces no llegue a 0,5 ni
        # haya raíz de evento. Las guardas de abajo (1x1,
        # crónica contra jugada, jugada/ángulo nuevo) siguen
        # aplicando.
        titulo_i0 = (noticias[i].get("titulo") or "").lower()
        titulo_j0 = (noticias[j].get("titulo") or "").lower()
        marcadores = (set(re.findall(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b",
                                     titulo_i0))
                      & set(re.findall(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b",
                                       titulo_j0)))
        mismo_marcador = bool(marcadores) and len(
            {r for r in compartidas if not r.isdigit()}
            - _GENERICAS) >= 1
        # Vía título+resumen (ver raices_completas): mismo
        # marcador o mismo evento en el texto completo, con
        # al menos dos nombres propios y seis raíces con
        # contenido compartidas. Dos partidos distintos con
        # el mismo marcador no comparten equipos/jugadores.
        completas = raices_completas[i] & raices_completas[j]
        texto_i = (titulo_i0 + " "
                   + (noticias[i].get("resumen_propio") or "").lower())
        texto_j = (titulo_j0 + " "
                   + (noticias[j].get("resumen_propio") or "").lower())
        marcadores_completos = (
            set(re.findall(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b", texto_i))
            & set(re.findall(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b", texto_j)))
        # Solo dos vías, para no fusionar ángulos distintos
        # del mismo partido de fútbol (audio de la expulsión
        # de Gerard, gesto con Flick, máscara de Joan García:
        # mismo 3-0 en el resumen y piezas distintas): crónica
        # de baloncesto con el mismo marcador (Lleida,
        # Unicaja, Murcia x2 en ACB) o hazaña estadística
        # compartida en el texto completo (triples/récord/
        # hat-trick: Unicaja y Arnu).
        _comp_i = str(noticias[i].get("competicion", "")).lower()
        _comp_j = str(noticias[j].get("competicion", "")).lower()
        mismo_hecho_completo = bool(
            raices_completas[i] and raices_completas[j]
            and len(completas - _GENERICAS) >= 6
            and len(propios_completos[i] & propios_completos[j]) >= 2
            and ((marcadores_completos
                  and _comp_i == _comp_j
                  and _comp_i in ("nba", "acb", "euroliga",
                                  "baloncesto"))
                 or (completas & {"triple", "hattri", "record"})))
        # Evento + nombre propio compartido («lesión de Mario
        # Gila» en la pieza SPORT sin resumen/foto y en la
        # crónica AS del Milan-Como): la contención del
        # titular corto no llega a 0,5 porque cada medio suma
        # su ángulo, pero evento y protagonista coinciden.
        # Las cifras del marcador no cuentan como raíces de
        # contenido aquí: «Lleida gana 95-91 pero pierde a su
        # base por lesión» es ángulo distinto de la crónica
        # 95-91 y caía por 95+91+lesión.
        _compartidas_texto = {r for r in compartidas
                              if not r.isdigit()}
        evento_con_propio = bool(
            len(_compartidas_texto) >= 3
            and (compartidas & _EVENTO)
            and len(propios[i] & propios[j]) >= 2)
        # Protagonista + evento compartidos aunque el titular
        # corto solo comparta esas dos raíces («Oficial:
        # Scariolo ficha por el Hapoel» / «Scariolo regresa a
        # los banquillos» comparten scariolo+fichaj tras
        # sinonimizar; «escándalo... Bucks» / «castigo a los
        # Milwaukee Bucks» comparten bucks+sancio). La guarda
        # de competición y las de jugada/ángulo siguen abajo.
        if not evento_con_propio:
            evento_con_propio = bool(
                len(compartidas) >= 2
                and (compartidas & (_EVENTO - {"expuls"}))
                and (propios[i] & propios[j])
                and any(r in (propios[i] & propios[j])
                        for r in compartidas))
            # «Scariolo, hasta 2030 en el Hapoel» no nombra el
            # evento: protagonista + club compartidos y el
            # evento en la otra pieza es el mismo fichaje.
            if not evento_con_propio:
                evento_con_propio = bool(
                    len(propios[i] & propios[j]) >= 2
                    and len(compartidas) >= 2
                    and ((a | b) & {"fichaj", "renova", "sancio",
                                    "salida"}))
        # Hazaña estadística idéntica: mismo jugador, misma
        # cifra y puntos en el titular («Flagg mete 48
        # puntazos» / «...Flagg... anota 48 puntos a los
        # Bulls», 2026-12-20 x2 en el top-100). Sin cifra
        # compartida no entra («Flagg es el futuro» se queda).
        estadistica_compartida = bool(
            any(r.isdigit() and len(r) >= 2 for r in compartidas)
            and "puntos" in compartidas
            and (propios[i] & propios[j]))
        # La misma hazaña/lesión con la cifra o el protagonista
        # solo en el resumen ya guardado («Flagg mete 48
        # puntazos» + «Flagg es el futuro», cuyo resumen trae
        # los 48 ante Chicago; «Los Thunder de Aday Mara,
        # gafados» + «La plaga de lesiones de los Thunder»,
        # ambos por la rotura de cruzado de Ajay Mitchell,
        # 2026-12-20 x2 en el top-100): texto completo con
        # >=2 propios y >=6 raíces compartidas y la misma
        # cifra de puntos o el mismo parte médico. Sin cifra
        # ni parte compartidos no entra: dos ángulos distintos
        # del mismo jugador se quedan.
        estadistica_completa = bool(
            raices_completas[i] and raices_completas[j]
            and len(completas - _GENERICAS) >= 5
            and len(propios_completos[i] & propios_completos[j]) >= 2
            and ((any(r.isdigit() and len(r) >= 2
                      for r in completas)
                  and "puntos" in completas)
                 or ({"ligame", "cruzad"} <= completas)
                 or ({"lesion", "tempor"} <= completas
                     and len(propios_completos[i]
                             & propios_completos[j]) >= 3)))
        # Misma declaración entrecomillada del mismo
        # protagonista («Mourinho: Perdimos puntos por la
        # mano negra» SPORT sin foto ni resumen + «Mourinho
        # denuncia una mano negra» MD; «Sekulic: Atravesamos
        # una situación complicada» MARCA + «Sekulic: Es una
        # situación complicada» MD, 2026-12-20 x2 en el
        # top-100): la cita literal compartida (2+ palabras)
        # y el apellido en ambos titulares es la misma rueda
        # de prensa. Citas distintas del mismo entrenador no
        # comparten entrecomillado y se quedan.
        cita_compartida = bool(
            citas[i] & citas[j]
            and (propios[i] & propios[j]))
        # Crónica de baloncesto del mismo partido sin marcador
        # en los dos titulares ni resumen previo en el ciclo
        # («100-81: Baskonia despierta... y hunde más al
        # Andorra» MD + «El acelerón final del Kosner Baskonia
        # hunde aún más al colista MoraBanc Andorra» MARCA,
        # ACB 2026-12-20, x2 y una tercera crónica AS): dos
        # nombres propios (los dos equipos) y el mismo verbo
        # de desenlace en la misma competición y ventana es
        # el mismo partido. No se mete el verbo en _EVENTO:
        # «Baskonia gana al Andorra» y «Baskonia gana al
        # Valencia» compartirían equipo+verbo y son partidos
        # distintos; aquí hacen falta los dos equipos.
        # «Aniquilan» no estaba: «Los Celtics aniquilan a los
        # Heat» + «...y mandan un mensaje a la NBA» (MARCA x2,
        # top-100 del 2026-12-26 19:49 UTC) ocupaban 2 huecos
        # NBA para la misma crónica. Arrasa/destroza/humilla
        # son el mismo desenlace con dos equipos compartidos.
        _DESENLACE = {"hunde", "hundio", "arroll", "golea",
                      "remont", "aplast", "vapule", "barre",
                      "derrot", "vence", "gana", "gano",
                      "aniqui", "arrasa", "destro", "humill"}
        cronica_baloncesto = bool(
            _comp_i == _comp_j
            and _comp_i in ("nba", "acb", "euroliga", "baloncesto")
            and len(propios[i] & propios[j]) >= 2
            and len(compartidas - _GENERICAS) >= 3
            and (compartidas & _DESENLACE))
        # Anuncio de horarios de una ronda (2026-12-21 18:37-
        # 19:18 UTC, 6 piezas del mismo anuncio en el top-100:
        # «Ya se conocen todos los horarios de los octavos de
        # Copa» MD/AS/SPORT + «Ya hay horario para el Sporting-
        # Barça» + «Ya hay horario del Athletic-Deportivo» +
        # «Regalo de Reyes para la Real con el horario de los
        # octavos»): la pieza general de la ronda ya trae el
        # horario de cada cruce, la específica por equipo es el
        # mismo anuncio. Solo colapsa específica contra general
        # (octavos/todos/fechas) con horario+copa en ambas; dos
        # específicas de equipos distintos sin general se quedan.
        def _anuncio_general(titulo):
            return "horari" in titulo and "copa" in titulo and (
                "octavo" in titulo or "todos los horarios" in titulo
                or "fechas y horarios" in titulo)
        def _anuncio_horario(titulo):
            return "horari" in titulo and "copa" in titulo
        _ti = unicodedata.normalize("NFKD", titulo_i0)
        _ti = "".join(c for c in _ti
                      if not unicodedata.combining(c))
        _tj = unicodedata.normalize("NFKD", titulo_j0)
        _tj = "".join(c for c in _tj
                      if not unicodedata.combining(c))
        anuncio_horarios = bool(
            (_anuncio_general(_ti) and _anuncio_horario(_tj))
            or (_anuncio_general(_tj) and _anuncio_horario(_ti)))
        if not mismo_marcador and not mismo_hecho_completo \
                and not evento_con_propio \
                and not estadistica_compartida \
                and not estadistica_completa \
                and not cita_compartida \
                and not anuncio_horarios \
                and not cronica_baloncesto:
            if len(compartidas) < 3 or \
                    len(compartidas) / min(len(a), len(b)) < 0.5:
                return False
            if len(compartidas - _GENERICAS) < 2:
                return False
            if not (compartidas & _EVENTO):
                return False
        comp_i = str(noticias[i].get("competicion", "")).lower()
        comp_j = str(noticias[j].get("competicion", "")).lower()
        if comp_i != comp_j and "general" not in (comp_i, comp_j) \
                and "deportes" not in (comp_i, comp_j):
            return False
        titulo_i = (noticias[i].get("titulo") or "").lower()
        titulo_j = (noticias[j].get("titulo") or "").lower()
        if "1x1" in titulo_i and "1x1" in titulo_j:
            return False
        def _es_cronica(titulo):
            return bool(re.search(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b",
                                  titulo)) or "resumen, goles" in titulo \
                or "resumen y goles" in titulo
        # Crónica con marcador contra ángulo sin marcador ya
        # no bloquea si el texto completo (o evento+propio)
        # acredita el mismo hecho; sin esa prueba sigue
        # bloqueando (crónica contra jugada suelta).
        if _es_cronica(titulo_i) != _es_cronica(titulo_j) \
                and not mismo_hecho_completo \
                and not evento_con_propio \
                and not estadistica_compartida \
                and not estadistica_completa \
                and not cita_compartida \
                and not cronica_baloncesto:
            return False
        if (a ^ b) & _ANGULO:
            return False
        if (a ^ b) & _JUGADA and not mismo_hecho_completo:
            return False
        return True
    fechas = []
    for n in noticias:
        try:
            fechas.append(datetime.fromisoformat(
                str(n.get("fecha", "")).replace("Z", "+00:00")))
        except ValueError:
            fechas.append(None)
    for i in range(len(noticias)):
        if i in descartar or not tokens[i]:
            continue
        for j in range(i + 1, len(noticias)):
            if j in descartar or not tokens[j]:
                continue
            if "1x1" in (noticias[i].get("titulo") or "") and \
                    "1x1" in (noticias[j].get("titulo") or ""):
                continue
            if fechas[i] and fechas[j] and abs(
                    (fechas[i] - fechas[j]).total_seconds()) > horas * 3600:
                continue
            union = tokens[i] | tokens[j]
            if not union or (len(tokens[i] & tokens[j]) / len(union) < umbral
                             and not _mismo_hecho(i, j)):
                continue
            mejor = max((i, j), key=lambda k: (
                bool(noticias[k].get("resumen_propio")),
                bool(noticias[k].get("imagen")), -k))
            descartar.add(j if mejor == i else i)
            if mejor == j:
                break
    resultado = [n for k, n in enumerate(noticias) if k not in descartar]
    return resultado, len(descartar)

def titulo_es_pagina_partido(titulo):
    """Páginas de partido de ACB.com («Unicaja vs Asisa Joventut Dec 19,
    2026» y su gemela «19 dic 2026»): no son noticias, no traen foto ni
    resumen y el 2026-12-19 ocupaban 4 de los 6 huecos del cupo ACB.
    Solo se descarta el enfrentamiento pelado con la fecha al final y
    sin dos puntos: «Lakers vs Wolves: Doncic...» sí es noticia."""
    texto = re.sub(r"\s+", " ", (titulo or "")).strip().lower()
    # Páginas de partido de ESPN Deportes («Flames vs. Panthers
    # (19 de Dic., 2026) Resultados en Vivo», NHL y college,
    # 2026-12-19): sin foto ni resumen, ocupaban hueco del
    # top-100. Un «X vs Y ... resultados en vivo» es la página
    # del partido, no una noticia, venga de quien venga.
    if "resultados en vivo" in texto and re.search(r"\bvs\.?\b", texto):
        return True
    # El RSS de Google News trae el medio al final («... 19 dic 2026 -
    # ACB»): sin quitarlo, la fecha no queda al final y el filtro no
    # cazaba las páginas reales (visto en el primer run tras #147).
    texto = re.sub(r"\s*[-|]\s*[^-|]{2,40}$", "", texto).strip()
    if ":" in texto or not re.search(r"\bvs\.?\b", texto):
        return False
    meses = (r"(ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic|"
             r"jan|apr|aug|dec)")
    return bool(
        re.search(r"\b\d{1,2}\s+" + meses + r"\.?\s+\d{4}$", texto)
        or re.search(r"\b" + meses + r"\.?\s+\d{1,2},?\s+\d{4}$", texto)
        or re.search(r"\b\d{1,2}/\d{1,2}/\d{2,4}$", texto))


def titulo_es_pagina_datos(titulo, enlace=""):
    """Páginas de datos/apuestas que el RSS cuela como si fueran
    noticias (2026-12-19 22:19 UTC, panel Champions 0/3 resumen y
    0/3 foto): «UEFA Champions League: Resultados en vivo, partidos
    y tablas» (365Scores), «Estadísticas de goles de Inter... más
    de 2.5, ambos anotan y arco en cero» y «Tabla de Posiciones
    Ligue 1... Clasificación y Puntos Hoy» (dongqiudi /standings/).
    No son noticias: sin resumen ni foto posibles ocupaban el cupo
    de panel y desplazaban crónicas resumibles. Una crónica que
    mencione la clasificación en el titular no cae: se exige la
    fórmula de página de servicio, no la palabra suelta."""
    texto = re.sub(r"\s+", " ", (titulo or "")).strip().lower()
    enlace = (enlace or "").lower()
    # Dongqiudi (All Football) fuera entero, no solo sus fichas:
    # el 2026-12-20 00:31 UTC metía 5 piezas de hace 3-6 días en
    # el top-100 («Bayern cae ante el Hoffenheim» del 14, sin
    # resumen; «Resultados de Sheriff 2018/19» SEO) rellenando
    # los cupos Bundesliga/Ligue 1/Champions/Europa League. Es un
    # agregador con traducción automática, no un medio original:
    # cada tanda tapaba una ruta (/standings/, /stats/, /season/,
    # /round/) y entraba por /es/news/.
    if "dongqiudi.com" in enlace:
        return True
    # Plantillas y servicio colados como noticia (top-100 del
    # 2026-12-21 20:18 UTC, sin resumen propio): crónica/jugadas
    # plantilla de ESPN Deportes (/cronica/_/juegoId, /jugadas/_/
    # juegoId, «Resumen del partido Warriors 116-101 Bucks» y
    # «Relato Suns 105-96 Grizzlies»), ficha de alineaciones de
    # Eurosport (live-lineup, «NK Celje - NEC Convocatoria &
    # Alineación»), guía de TV de DAZN («Programación DAZN
    # España: Guía de TV y qué ver hoy», cupo Champions) y promo
    # de programa («Sigue en directo el programa Colgados del
    # Aro», cupo ACB). No son piezas: fuera en la ingesta y sin
    # gastar cuota IA. Una crónica con titular propio no cae:
    # se exige la ruta plantilla o la fórmula de servicio.
    if any(x in enlace for x in ("/cronica/_/juegoid",
                                  "/jugadas/_/juegoid",
                                  "live-lineup", "live-line")):
        return True
    if "guía de tv" in texto or "guia de tv" in texto or \
            ("programación" in texto and "qué ver hoy" in texto) or \
            ("programacion" in texto and "que ver hoy" in texto):
        return True
    # Servicio colado tras #314 (top-100 2026-12-26 11:22 UTC):
    # ficha plantilla de equipo de Footboom («Greystones United:
    # partidos, resultados y plantilla», /football/team/, sin foto,
    # cupo Europa League x2), agenda de Olé («Partidos de HOY...:
    # horario y por dónde ver fútbol en vivo», /agenda-deportiva/)
    # y guía de TV de La Vanguardia («... hoy en TV: horarios y
    # canales», /deportes-hoy/). No son piezas. Una noticia sobre
    # derechos de TV o sobre la plantilla de un equipo no cae:
    # se exige la ruta plantilla o la fórmula de servicio.
    # Ficha de partido futuro Footboom (/football/game/...2027,
    # «CE Europa vs Real Madrid B en vivo: alineaciones y stats»)
    # y líderes plantilla ACB (/lideres/detalle) ocupaban Europa
    # League/ACB sin resumen el 2026-12-26: plantillas, no piezas.
    if "/football/game/" in enlace or "/lideres/detalle" in enlace or \
            "alineaciones y stats" in texto or \
            texto.lstrip().startswith(("líderes históricos en puntos",
                                       "lideres historicos en puntos")):
        return True
    if "/football/team/" in enlace or \
            "partidos, resultados y plantilla" in texto or \
            "resultados y plantilla" in texto:
        return True
    if "/agenda-deportiva/" in enlace or "/deportes-hoy/" in enlace or \
            "horario y por dónde ver" in texto or \
            "horario y por donde ver" in texto or \
            ("hoy en tv" in texto and ("horarios" in texto
                                        or "canales" in texto)):
        return True
    if "en directo el programa" in texto or \
            "en vivo el programa" in texto:
        return True
    if "convocatoria & alineación" in texto or \
            "convocatoria y alineación" in texto or \
            "convocatoria & alineacion" in texto or \
            "convocatoria y alineacion" in texto:
        return True
    # 1x1/notas «al descanso»: pieza efímera de mitad de partido
    # («El 1x1 del Barça contra la Real Sociedad al descanso»,
    # SPORT 2026-12-19 20:55 UTC, sin foto ni resumen con el
    # partido ya acabado). El 1x1 final, sin «al descanso», sí
    # es noticia y no cae.
    if "al descanso" in texto and ("1x1" in texto
                                   or "notas" in texto):
        return True
    # Promo Biwenger, encuesta-votación y regional catalán:
    # ver motivo_no_resumible; aquí caen en la ingesta. El 1x1
    # final NO cae (es noticia, solo deja de resumirse).
    if "biwenger" in texto or "biwenger" in enlace \
            or "superpica" in texto:
        return True
    if texto.startswith("encuesta ") and ":" in texto[:30]:
        return True
    if "/futbol-catala/" in enlace or "primera catalana" in texto \
            or "lliga elit" in texto:
        return True
    # Streaming DAZN (/en-ES/home/ + «Live Stream Online»):
    # ver motivo_no_resumible; aquí cae en la ingesta.
    if "/home/" in enlace or "live stream" in texto:
        return True
    # Corazón/política de grada, no deporte: «Bebé y boda
    # para dos estrellas del baloncesto mundial» (MARCA, cupo
    # NBA) y «El Spotify Camp Nou recibe a Márquez con
    # silbidos y a Puigdemont, con aplausos» (AS, LaLiga)
    # ocupaban hueco del top-100 el 2026-12-20 01:28 UTC.
    if "bebé y boda" in texto or "bebe y boda" in texto \
            or ("con silbidos" in texto
                and "con aplausos" in texto):
        return True
    # Ficha de estadísticas del partido en inglés en la URL
    # («Estadísticas: FC Bayern vs. Bremen», fcbayern.com
    # /matches/.../statistics, 2026-12-20 00:58 UTC: sin foto ni
    # resumen ocupaba el cupo Bundesliga tras salir dongqiudi) y
    # servicio de 365Scores («UEFA Europa League: Resultados en
    # Vivo y Calendario de Fútbol», mismo ciclo, cupo Europa
    # League sin foto ni resumen).
    if "/statistics" in enlace:
        return True
    if "resultados en vivo" in texto and (
            "calendario" in texto or "tablas" in texto):
        return True
    if "/standings/" in enlace:
        return True
    # Ficha de partido de Forza Football y portada del diario
    # como «noticia» («La portada de SPORT de hoy, domingo 20
    # de diciembre de 2026», 2026-12-19 23:26 UTC, sin foto ni
    # resumen en el top-100): páginas de servicio, no piezas.
    if "/match/" in enlace or "info del partido" in texto:
        return True
    if texto.startswith(("la portada de ", "portada de ")) and \
            " de hoy" in texto:
        return True
    # «Portada MD Gipuzkoa 20 de diciembre» (MD 2026-12-19
    # 23:25 UTC): la portada impresa del diario como «noticia»,
    # sin resumen posible y con la foto de la propia portada.
    # «Clasificación: El Madrid se mantiene...» (Eurosport, URL
    # /clasificacion-actualizada-hoy-...) y «Estadísticas de
    # tiros de esquina... Apollon 2015/16» (dongqiudi /stats/,
    # Europa League) igual: servicio/datos, no piezas. Sin
    # descartarlas en la ingesta ocupaban top-100 y cupo de
    # panel (LaLiga/Europa League) sin foto o sin resumen.
    if re.match(r"(la )?portada\b.*\b\d{1,2} de (enero|febrero|"
                r"marzo|abril|mayo|junio|julio|agosto|septiembre|"
                r"octubre|noviembre|diciembre)\b", texto):
        return True
    if texto.startswith(("clasificación:", "clasificacion:",
                         "clasificación de ", "clasificacion de ")):
        return True
    if any(x in enlace for x in ("/stats/", "/clasificacion",
                                 "/estadisticas/", "/standings/")):
        return True
    # Fichas de temporada/jornada de dongqiudi («Resultados y
    # calendario de la Champions League 2026/27» /season/ y
    # «2. Bundesliga 2025/26 jornada 19: resultados» /round/,
    # 2026-12-20 00:24 UTC): con foto y resumen de datos
    # ocupaban los paneles Champions y Bundesliga.
    if any(x in enlace for x in ("/season/", "/round/")) or \
            "resultados y calendario" in texto:
        return True
    # Listado paginado de sección («Euroleague» de Eurohoops,
    # /page/1437/), servicio de jornada («horarios, resultados
    # de los partidos») e índice genérico («Noticias X - Y: ...»):
    # ver motivo_no_resumible; aquí se descartan en la ingesta
    # para que no ocupen hueco del top-100.
    if re.search(r"/(page|pagina)/\d+/?($|\?)", enlace):
        return True
    if any(x in texto for x in ("horarios, resultados",
                                 "horarios y resultados",
                                 "resultados y horarios")):
        return True
    if re.match(r"noticias\s+.+\s-\s.+:", texto):
        return True
    # Servicio de cantera y ficha de partido pelada (top-100
    # 2026-12-26 14:26 UTC): «Horarios del Infantil B en el
    # XXX Torneo Internacional LaLiga FC Futures» (Real Madrid
    # oficial, con foto y sin resumen) y «Flamengo vs
    # Fluminense» (TUDN vía Google, sin foto ni resumen) no son
    # piezas. Una crónica «X vs Y: ...» con titular propio no
    # cae: se exige que el título sea solo el enfrentamiento.
    # Vídeo-quiz de OneFootball («Bundesliga Quiz HARD!»,
    # cupo Bundesliga sin resumen) igual: entretenimiento del
    # medio, no noticia; una pieza sobre un concurso con
    # titular propio y sin ruta de vídeo no cae.
    if texto.startswith(("horarios del ", "horarios de la ",
                         "horarios de los ", "horario del ",
                         "horario de la ")) and any(
            x in texto for x in ("torneo", "infantil", "juvenil",
                                 "cadete", "cantera", "futures")):
        return True
    if re.fullmatch(r"[\wáéíóúñü .'-]{2,40} vs\.? "
                    r"[\wáéíóúñü .'-]{2,40}", texto):
        return True
    if " quiz" in texto and ("/video" in enlace
                             or texto.rstrip("!¡ ").endswith(
                                 ("quiz", "hard"))):
        return True
    if any(x in texto for x in ("tabla de posiciones",
                                 "clasificación y puntos",
                                 "clasificacion y puntos",
                                 "partidos y tablas",
                                 "resultados, partidos y tablas")):
        return True
    if texto.startswith(("así está la clasificación",
                         "asi esta la clasificacion",
                         "así queda la clasificación",
                         "asi queda la clasificacion",
                         "así va la clasificación",
                         "asi va la clasificacion",
                         "cómo queda la clasificación",
                         "como queda la clasificacion")):
        return True
    if ("estadísticas de goles" in texto
            or "estadisticas de goles" in texto) and any(
            x in texto for x in ("ambos anotan", "arco en cero",
                                  "más de 2.5", "mas de 2.5",
                                  "over 2.5")):
        return True
    return False


def titulo_es_generico(titulo):
    """Evita publicar nombres de secciones o páginas como si fueran noticias."""
    texto = re.sub(r"\s+", " ", (titulo or "")).strip().lower()
    titulos_genericos = {
        "premier league", "nba", "football", "basketball",
        "fútbol", "futbol", "baloncesto", "deportes",
        "últimas noticias", "ultimas noticias", "latest news",
        "home", "portada", "noticias",
        # «Euroleague» (10 letras) escapaba al corte de longitud
        # y entró como noticia con resumen de otra pieza.
        "euroleague", "euroliga", "champions league",
        "uefa champions league", "europa league",
        "conference league", "la liga", "laliga", "liga endesa",
        "serie a", "bundesliga", "ligue 1", "liga mx",
        "copa del rey", "mercado de fichajes", "fichajes"
    }
    return texto in titulos_genericos or len(texto) < 9


def titular_probablemente_ingles(titulo, enlace=""):
    """Descarta titulares claramente no españoles sin traducir.

    Además del vocabulario, la edición de la fuente manda: BBC,
    Guardian, Sky, ESPN.com y Eurohoops /en/ publican en inglés
    aunque el titular sea corto («Turk Telekom lands Akwasi
    Yeboah», 1 solo acierto) y el portugués de OneFootball
    («Melhores momentos: Leipzig 2 x 0 Dortmund») tampoco es
    español. Medido el 2026-12-19 20:48 UTC: 8/100 titulares del
    top-100 no estaban en español. ESPN Deportes y Eurohoops /es/
    no entran en la regla de fuente.
    """
    # NFKD: los titulares de YouTube en negrita Unicode
    # («𝐂𝐑𝐀𝐙𝐘 𝐒𝐂𝐄𝐍𝐄𝐒») no tokenizaban como [a-z] y escapaban.
    import unicodedata as _ud
    _norm = "".join(c for c in _ud.normalize("NFKD", titulo or "")
                    if not _ud.combining(c))
    palabras = set(re.findall(r"\b[a-z]+\b", _norm.lower()))
    ingles = {
        "the", "and", "for", "with", "from", "after", "before", "beats",
        "winner", "seeking", "exit", "saturday", "gossip", "favourite",
        "owner", "hits", "back", "two", "time", "breaking", "down",
        "future", "now", "says", "said", "will", "could", "would", "has",
        "have", "had", "are", "is", "was", "were", "his", "her", "their",
        "than", "over", "under", "into", "out", "report", "reports",
        "talks", "race", "sign", "signing", "loan", "bid", "target",
        "wants", "reveals", "revealed", "claims", "according", "tighten",
        "grip", "spot", "thrashing", "debutant", "earn", "earns", "earned",
        "win", "wins", "won", "loss", "lose", "lost", "draw", "manager",
        "boss", "coach", "brink", "leaving", "hire", "hires", "appointed",
        "choice", "lead", "attacking", "play", "talent", "development",
        "polite", "pleasant", "uninspiring", "new", "why", "as", "on",
        "of", "to", "in", "at", "an", "a", "all", "both", "first", "last",
        "head", "clash", "deal", "face", "faces", "beat", "ahead",
        "behind", "home", "away", "star", "stars", "game", "match",
        "season", "team", "club", "player", "players", "injury", "injured",
        "return", "returns", "latest", "updates",
        # Verbos y giros de crónica inglesa que se colaban en el
        # top-100 del 2026-12-19 con solo 1-2 aciertos («Gakpo
        # double sees Liverpool jump to third», «Coventry earn late
        # point to extend winless run», «Chelsea ease past...»,
        # «McClaren takes interim charge... after sacking» y el
        # rugby «treble as seven-try Leinster beat Glasgow»):
        # sin traducir rompen la portada en español y duplican la
        # misma noticia que ya traen los medios en español.
        "double", "sees", "jump", "jumps", "third", "late", "point",
        "points", "extend", "extends", "winless", "run", "ease",
        "eases", "past", "reach", "reaches", "quarter", "finals",
        "make", "makes", "debut", "scores", "twice", "against",
        "sends", "takes", "interim", "charge", "sacking", "treble",
        "seven", "try", "problem", "looms", "drags", "seals",
        "edges", "holds", "stuns", "cruises", "thrashes", "slumps",
        # Crónicas BBC/Guardian/Sky/Eurohoops del top-100 del
        # 2026-12-19 («Spurs denied 'clear penalty' in Liverpool
        # defeat», «European football: ... double sends Leverkusen
        # top; Milan held by Como», «Donnarumma slips up again to
        # leave questions over Man City keeper», «Maresca admits he
        # was shaking after Donnarumma error», «Harden passes Bryant
        # for 50-point games», «Panathinaikos against Greek
        # federation presidential candidate: shocking allegations»):
        "denied", "penalty", "defeat", "clear", "european", "held",
        "top", "slips", "again", "leave", "questions", "keeper",
        "admits", "shaking", "rivalry", "gone", "cold", "hope",
        "passes", "games", "lands", "federation", "presidential",
        "candidate", "shocking", "allegations", "greek", "throwing",
        # Sky live-blog que sobrevivió a la #169 («Spurs latest:
        # De Zerbi backs Solanke to rediscover form despite
        # Liverpool misses», top-100 20:55 UTC):
        "backs", "despite", "misses", "rediscover",
        # Página de partido de ESPN.com colada el 2026-12-19
        # 21:08 UTC («Liverpool 2-1 Spurs (Dec 19, 2026) Game
        # Analysis»): con enlace de Google News sin resolver solo
        # sumaba «game» y no llegaba al umbral de 3 aciertos.
        "analysis", "preview", "recap", "highlights", "lineups",
        "predicted", "standings", "schedule", "scores",
        # «Serie A official line-ups: Milan vs. Como» (Yahoo
        # Sports, 2026-12-19 15:45 UTC) entraba con resumen en
        # español pero titular en inglés: line-ups se tokeniza
        # como line+ups y solo sumaba «a». «official/line/ups»
        # no son palabras españolas de titular deportivo.
        "official", "line", "ups", "watch", "stream", "online",
        # Titulares de vídeo de Fabrizio Romano (YouTube,
        # 2026-12-20: «RIO BOMBA TRUTH! RICHARLISON & RAUM
        # BIDS! THAT UNITED DREAM?! LEAVING IN 2027!» solo
        # sumaba leaving+in y entraba en el pool): vocabulario
        # de mercado en inglés que no es español deportivo.
        "truth", "bids", "dream", "boom", "swap", "exclusive",
        "here", "we", "go", "decision", "money", "extra",
        "move", "clubs", "that", "this", "want", "wants",
        "crazy", "scenes", "let", "meet", "wearing", "climbed",
        "furious", "unhappy", "takeover", "feelings", "policy",
        "cost", "cut", "sure", "hijack", "more", "than",
        "transfer", "rumors", "rumours", "eye", "news",
        "crash", "disaster", "boom", "all", "top", "plan",
        # «Mourinho defends Vini Jr. benching...» (ESPN vía
        # Google News sin resolver, 2026-12-21): defends/
        # benching no sumaban y el titular en inglés entraba
        # como noticia sin resumen ni imagen.
        "defends", "defend", "defended", "benching", "benched",
        "drops", "dropped", "starting", "lineup", "ruled",
        "sidelined", "doubt", "boost", "blow", "setback",
        # «Fàbregas gives verdict on Como performance against
        # Milan» (Yahoo Sports, top-100 2026-12-21): solo sumaba
        # on+against y el acento de Fàbregas tapaba el inglés.
        "gives", "verdict", "performance", "praises", "hails",
        # BBC F1 2026-12-26: «From caravans to Las Vegas - Palmowski's
        # road to F1 Academy glory» solo sumaba from+to y «las» (Las
        # Vegas) contaba como marcador español.
        "road", "glory", "caravans",
        # Fabrizio YouTube 2026-12-26: «LUKAKU SURPRISE! BALDE
        # BLITZ! TRENT: BIG DECISION! MAN UTD REJECT: DIFFERENT
        # IDEA! JJ: 7 FIGURE!» solo sumaba decision.
        "surprise", "blitz", "reject", "different", "figure", "big"
    }
    espanol = {
        "el", "la", "los", "las", "del", "de", "en", "con", "para", "por",
        "una", "un", "que", "tras", "segun", "sobre", "contra", "como",
        "hoy", "este", "esta", "estos", "estas", "su", "sus", "podria",
        "sera", "fue", "han", "ha", "entre", "ante", "desde", "hasta",
        "tambien", "pero", "mas", "y"
    }
    english_hits = len(palabras & ingles)
    spanish_hits = len(palabras & espanol)
    # «Game Analysis» / «Match Preview» son páginas de partido en
    # inglés aunque el enlace aún sea el indirecto de Google News.
    if {"game", "analysis"} <= palabras or \
            {"match", "preview"} <= palabras:
        return True
    # «LIVE BLOG: Liverpool vs Tottenham Hotspur | Premier League»
    # (beIN vía Google, 2026-12-19 23:57 CET) entró sin foto ni
    # resumen: live/blog no estaban en el vocabulario inglés.
    if {"live", "blog"} <= palabras:
        return True
    if {"watch", "stream"} <= palabras or \
            {"live", "stream"} <= palabras:
        return True
    # Portugués inequívoco (OneFootball mezcla ediciones).
    if palabras & {"melhores", "confira", "escalacao", "escalação",
                   "gols", "veja"} or "ao vivo" in (titulo or "").lower():
        return True
    # Alemán inequívoco: «Wir öffnen 1000 Champions League
    # Packs - Bis ich alle goldenen Karten habe!» (OneFootball
    # /video/, 2026-12-20 00:24 UTC) ocupaba el panel Champions
    # sin resumen posible. Dos marcas alemanas sin ninguna
    # española; ninguna de estas palabras es española.
    aleman = {"wir", "ich", "und", "die", "das", "der", "ist",
              "nicht", "mit", "alle", "habe", "bis", "goldenen",
              "karten", "sieg", "spiel", "gegen", "nach", "vor",
              "beim", "vom", "zum", "zur", "auch", "noch", "schon"}
    if len(palabras & aleman) >= 2 and spanish_hits == 0:
        return True
    # Edición en inglés de la fuente + ningún marcador español:
    # el titular no está en español aunque sea corto.
    enlace = (enlace or "").lower()
    host = enlace.split("://", 1)[-1].split("/", 1)[0].split(":", 1)[0]
    fuente_inglesa = (
        host in ("www.bbc.co.uk", "bbc.co.uk", "www.bbc.com", "bbc.com",
                 "www.theguardian.com", "theguardian.com",
                 "www.skysports.com", "skysports.com",
                 "www.espn.com", "espn.com",
                 "sports.yahoo.com", "www.yahoo.com", "yahoo.com")
        or ("eurohoops.net/en/" in enlace))
    # «de» no cuenta como marcador español en la regla de fuente:
    # es apellido en «De Zerbi»/«De Jong» y dejaba pasar el
    # live-blog de Sky de arriba. Un titular en español de verdad
    # trae más marcadores (el/la/los/con/para...).
    marcadores_espanol = spanish_hits - (1 if "de" in palabras else 0)
    if fuente_inglesa and marcadores_espanol == 0:
        return True
    # Vídeo de YouTube sin ningún marcador español y con 2+
    # palabras inglesas: es un canal en inglés (Romano),
    # aunque el titular sea corto y a gritos. Jijantes en
    # español trae marcadores (de/este/el/un/pero) o acentos.
    if ("youtube." in enlace or "youtu.be" in enlace) \
            and english_hits >= 2 and spanish_hits == 0 \
            and not re.search(r"[áéíóúñ¡¿]", (titulo or "").lower()):
        return True
    return english_hits >= 3 and english_hits >= spanish_hits + 2


def fuente_publicacion(entrada, medio_predeterminado):
    """Usa el medio editor original cuando el RSS procede de Google News."""
    origen = entrada.get("source")
    if isinstance(origen, dict):
        nombre = str(origen.get("title", "")).strip()
        if nombre:
            return nombre[:100]
    return medio_predeterminado


def enlace_publicacion(enlace, categoria=""):
    """Resuelve enlaces actuales de Google News y conserva el resultado en caché.

    La categoría decide el presupuesto: baloncesto tiene hueco
    garantizado con tope por liga (ver puede_resolver_google) y el
    resto usa lo que sobre del total. Sin presupuesto se devuelve el
    enlace indirecto tal cual, sin reintentar ni saltarse bloqueos:
    esa noticia queda no resumible esta pasada, como hasta ahora.
    """
    global RESOLUCIONES_GOOGLE_ESTA_EJECUCION

    host = (urlparse(enlace).hostname or "").lower()
    if host not in ("news.google.com", "www.google.com"):
        return enlace
    clave_cache = clave_cache_google(enlace)
    if clave_cache in ENLACES_RESUELTOS_GOOGLE:
        return ENLACES_RESUELTOS_GOOGLE[clave_cache]
    if not puede_resolver_google(categoria):
        return enlace

    # Si Google bloqueó temporalmente una URL, esperamos 12 horas antes de reintentarla.
    ultimo_intento = INTENTOS_RESOLUCION_GOOGLE.get(clave_cache)
    if ultimo_intento:
        try:
            fecha_intento = datetime.fromisoformat(ultimo_intento.replace("Z", "+00:00"))
            if (datetime.now(timezone.utc) - fecha_intento).total_seconds() < 43200:
                return enlace
        except (TypeError, ValueError):
            pass

    coincidencia = re.search(r"/(?:rss/)?articles/([^/?]+)", urlparse(enlace).path)
    if not coincidencia:
        return enlace

    RESOLUCIONES_GOOGLE_ESTA_EJECUCION += 1
    RESOLUCIONES_POR_CATEGORIA[categoria] = \
        RESOLUCIONES_POR_CATEGORIA.get(categoria, 0) + 1
    article_id = coincidencia.group(1)
    cabeceras = {
        "User-Agent": "Mozilla/5.0 (compatible; PelotaCalienteBot/1.0; +https://pelotacaliente.es/)",
        "Accept": "text/html,application/xhtml+xml"
    }

    try:
        pagina = SESION.get(
            "https://news.google.com/rss/articles/" + article_id,
            timeout=(5, 15),
            headers=cabeceras
        )
        pagina.raise_for_status()
        firma = re.search(r'data-n-a-sg="([^"]+)"', pagina.text)
        marca_tiempo = re.search(r'data-n-a-ts="([^"]+)"', pagina.text)
        if not firma or not marca_tiempo:
            raise ValueError("Google no entregó la firma de resolución.")

        solicitud = [
            "garturlreq",
            [["X", "X", ["X", "X"], None, None, 1, 1, "US:en", None, 1, None, None,
              None, None, None, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0],
            article_id,
            int(marca_tiempo.group(1)),
            firma.group(1)
        ]
        cuerpo = {
            "f.req": json.dumps([[["Fbv4je", json.dumps(solicitud), None, "generic"]]])
        }
        respuesta = SESION.post(
            "https://news.google.com/_/DotsSplashUi/data/batchexecute",
            data=cuerpo,
            headers={
                **cabeceras,
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                "Cookie": "CONSENT=YES+cb; SOCS=CAI"
            },
            timeout=(5, 15)
        )
        respuesta.raise_for_status()

        # Google puede anteponer una línea de protección y devolver varias filas.
        # Buscamos la fila RPC Fbv4je por su identificador, no por su posición.
        destino = ""
        for linea in respuesta.text.splitlines():
            linea = linea.strip()
            if not linea.startswith("[["):
                continue
            try:
                filas = json.loads(linea)
            except json.JSONDecodeError:
                continue
            for fila in filas:
                if not isinstance(fila, list) or len(fila) < 3 or fila[1] != "Fbv4je":
                    continue
                try:
                    carga = json.loads(fila[2])
                except (json.JSONDecodeError, TypeError):
                    continue
                if isinstance(carga, list) and len(carga) > 1:
                    destino = str(carga[1]).strip()
                    break
            if destino:
                break

        if not destino:
            # Compatibilidad con variantes de respuesta que incluyen garturlres.
            coincidencia_url = re.search(r'"garturlres","(https?://[^"]+)"', respuesta.text)
            if coincidencia_url:
                destino = coincidencia_url.group(1).replace(r"\\u003d", "=").replace(r"\\u0026", "&")

        host_final = (urlparse(destino).hostname or "").lower()

        if urlparse(destino).scheme in ("http", "https") and host_final and not host_final.endswith("google.com"):
            ENLACES_RESUELTOS_GOOGLE[clave_cache] = destino
            print(f"Enlace Google News resuelto: {host_final}")
            time.sleep(1)
            return destino

        raise ValueError("Google no devolvió una URL de publicación externa.")
    except (requests.RequestException, ValueError, IndexError, KeyError, TypeError) as error:
        print(f"No se pudo resolver Google News: {str(error)[:160]}")
        INTENTOS_RESOLUCION_GOOGLE[clave_cache] = datetime.now(timezone.utc).isoformat()
        time.sleep(1)
        return enlace


def titular_breve(titulo, limite=130):
    """Evita titulares excesivamente largos sin reescribir la información."""
    texto = re.sub(r"\s+", " ", (titulo or "")).strip()
    if len(texto) <= limite:
        return texto
    corte = texto.rfind(" ", 0, limite)
    return texto[:corte if corte >= 70 else limite].rstrip(" ,;:-") + "…"


def fecha_noticia(entrada):
    for campo in ("published", "updated", "created"):
        valor = entrada.get(campo)

        if valor:
            try:
                fecha = parsedate_to_datetime(valor)

                if fecha.tzinfo is None:
                    fecha = fecha.replace(tzinfo=timezone.utc)

                return fecha.astimezone(timezone.utc).isoformat()
            except Exception:
                pass

    for campo in ("published_parsed", "updated_parsed"):
        valor = entrada.get(campo)

        if valor:
            try:
                from calendar import timegm
                return datetime.fromtimestamp(
                    timegm(valor), timezone.utc
                ).isoformat()
            except Exception:
                pass

    # No inventamos una fecha actual: un RSS sin fecha no permite
    # verificar la antigüedad de la noticia.
    return None


def url_imagen_valida(url):
    if not url:
        return None

    url = url.strip()

    if url.startswith("//"):
        url = "https:" + url

    if not url.startswith(("https://", "http://")):
        return None

    # Vídeos y placeholders no son foto de noticia (AS colaba un .mp4 y
    # Mundo Deportivo su default.jpg en la portada, 2026-12-19).
    ruta = url.lower().split("?")[0]
    if ruta.endswith((".mp4", ".webm", ".mov", ".m3u8")):
        return None
    # El media_content de YouTube es el reproductor
    # (youtube.com/v/<id>?version=3, ancho 640) y ganaba a la
    # miniatura real (i.ytimg.com, 480) al ordenar por ancho:
    # la tarjeta salía con «imagen» inválida. La miniatura
    # vive en ytimg, nunca en youtube.com/youtu.be.
    host = url.lower().split("://", 1)[-1].split("/", 1)[0]
    if host in ("youtube.com", "www.youtube.com", "m.youtube.com",
                "youtu.be") or "/v/" in ruta and "youtube" in host:
        return None
    if ruta.endswith(("/default.jpg", "/default.jpeg", "/default.png",
                      "/placeholder.jpg", "/placeholder.png")):
        return None

    return url


def extraer_imagen(entrada, base_url, enlace=""):
    candidatos = []

    for campo in ("media_content", "media_thumbnail"):
        elementos = entrada.get(campo, [])

        if isinstance(elementos, dict):
            elementos = [elementos]

        for elemento in elementos:
            if isinstance(elemento, dict):
                # media_content de vídeo/audio no es foto aunque
                # declare más ancho que la miniatura (YouTube).
                tipo = str(elemento.get("type") or "")
                medio = str(elemento.get("medium") or "")
                if tipo and not tipo.startswith("image/"):
                    continue
                if medio and medio != "image":
                    continue
                try:
                    ancho = int(elemento.get("width") or 0)
                except (TypeError, ValueError):
                    ancho = 0
                candidatos.append((ancho, elemento.get("url")))

    for elemento in entrada.get("enclosures", []):
        if isinstance(elemento, dict):
            tipo = elemento.get("type", "")

            if tipo.startswith("image/") or not tipo:
                candidatos.append((0, elemento.get("href")))
                candidatos.append((0, elemento.get("url")))

    for elemento in entrada.get("links", []):
        if isinstance(elemento, dict):
            if elemento.get("type", "").startswith("image/"):
                candidatos.append((0, elemento.get("href")))

    for campo in ("image", "thumbnail"):
        valor = entrada.get(campo)

        if isinstance(valor, dict):
            candidatos.append((0, valor.get("href")))
            candidatos.append((0, valor.get("url")))
        elif isinstance(valor, str):
            candidatos.append((0, valor))

    bloques = []

    for campo in ("summary", "description", "content"):
        valor = entrada.get(campo, "")

        if isinstance(valor, list):
            bloques.extend(
                elemento.get("value", "")
                for elemento in valor
                if isinstance(elemento, dict)
            )
        elif isinstance(valor, str):
            bloques.append(valor)

    for bloque in bloques:
        encontrados = re.findall(
            r'<img[^>]+(?:src|data-src|data-original)=["\']([^"\']+)',
            bloque,
            re.IGNORECASE
        )
        candidatos.extend((0, encontrado) for encontrado in encontrados)
        # srcset/data-srcset: variantes con ancho declarado; manda la
        # mayor. Se parte solo ante «, url descriptor» para no romper
        # URL con comas (p. ej. transformaciones de CDN).
        for srcset in re.findall(
                r'(?:srcset|data-srcset)=["\']([^"\']+)', bloque, re.IGNORECASE):
            for parte in re.split(r',\s+(?=\S+\s+\d+(?:\.\d+)?[wx](?:\s|,|$))', srcset):
                coincidencia = re.match(
                    r'\s*(\S+)\s+(\d+(?:\.\d+)?)([wx])', parte)
                if coincidencia:
                    valor = float(coincidencia.group(2))
                    ancho = int(valor) if coincidencia.group(3) == "w" \
                        else int(valor * 800)
                    candidatos.append((ancho, coincidencia.group(1)))

    # Entre variantes del mismo medio manda la de mayor ancho declarado
    # (BBC/Guardian ofrecen miniaturas); el resto conserva su orden.
    for _ancho, candidato in sorted(candidatos, key=lambda c: -c[0]):
        imagen = url_imagen_valida(candidato)

        if imagen:
            return urljoin(base_url, imagen)

    # Vídeo de YouTube sin miniatura en el RSS: la real es
    # i.ytimg.com/vi/<id>/hqdefault.jpg, derivada del enlace
    # (watch/shorts/youtu.be), no una imagen inventada.
    coincidencia = re.search(
        r"(?:youtube\.com/(?:watch\?[^#]*v=|shorts/|embed/|v/)"
        r"|youtu\.be/)([A-Za-z0-9_-]{6,})", enlace or "")
    if coincidencia:
        return ("https://i.ytimg.com/vi/" + coincidencia.group(1)
                + "/hqdefault.jpg")
    return None


def clasificar_deporte(medio, titulo, enlace, categoria_base):
    """Identifica el deporte del titular sin asumir que todo es fútbol."""
    # URL con guiones («/premier-league/», «real-madrid-...») a
    # palabras: sin normalizar, Víctor Muñoz en Anfield salía
    # «deportes»/general y Milan-Como no entraba en Serie A.
    texto = " " + re.sub(r"[-_/]+", " ",
                         " ".join((medio, titulo, enlace)).lower()) + " "
    # «Boxing Day» en titular pero slug cortado en «boxing»
    # (MD /premier-league/.../gol-comico-apertura-boxing...)
    # seguía saliendo boxeo el 2026-12-26: si la jornada se
    # nombra, es fútbol aunque la URL traiga boxing suelto.
    if "boxing day" in texto and "boxeo" not in texto:
        return "futbol"
    reglas = [
        # Antes que fútbol: el enlace de ESPN Deportes lleva
        # «futbol-americano» y la noticia de NFL salía como fútbol.
        ("futbol-americano", [r"futbol americano", r"american football", r"\bnfl\b"]),
        # NHL y boxeo entraban como «deportes»/«argentina» (Olé y ESPN
        # Deportes, 2026-12-19) y ocupaban hueco de fútbol/baloncesto.
        ("hockey", [r"\bnhl\b", r"\bhockey\b"]),
        # «Boxing Day» es la jornada navideña de la Premier, no boxeo:
        # Buendía/Aston Villa y Dick Kerr Ladies salían «boxeo» (2026-12-26).
        ("boxeo", [r"\bboxeo\b", r"\bboxing\b(?! day)"]),
        ("cricket", [r"\bcricket\b"]),
        ("golf", [r"\bgolf\b"]),
        ("rugby", [r"\brugby\b"]),
        ("hipica", [r"horse racing"]),
        ("formula1", [r"formula 1", r"fórmula 1", r"\bf1\b", r"gran premio", r"colapinto", r"verstappen", r"leclerc", r"hamilton"]),
        ("tenis", [r"\btenis\b", r"wimbledon", r"roland garros", r"us open", r"\batp\b", r"\bwta\b", r"alcaraz", r"nadal"]),
        # «basquet» (Olé /basquet/, ESPN basquetbol): la Liga
        # Nacional argentina de básquet salía «argentina»/fútbol.
        # Franquicias/estrellas NBA y clubes ACB/Euroliga inequívocos:
        # «Kyrie Irving deja su partido de regreso...» (ESPN Deportes,
        # enlace /basquetbol/ sin «nba» en el titular) salía en el
        # cajón genérico «baloncesto» sin foto ni resumen, fuera del
        # apartado NBA (2026-12-19 21:53 UTC: NBA 6/6 y baloncesto
        # 0/1 en ambas coberturas). Nombres ambiguos (Heat, Magic,
        # Jazz, Kings...) solo con su ciudad.
        ("baloncesto", [r"\bnba\b", r"\bwnba\b", r"euroleague", r"euroliga", r"\bacb\b", r"liga endesa", r"basketball", r"baloncesto", r"basquet", r"básquet",
                        r"\bmavericks\b", r"\blakers\b", r"\bceltics\b",
                        r"golden state warriors", r"\bknicks\b",
                        r"chicago bulls", r"miami heat", r"phoenix suns",
                        r"milwaukee bucks", r"denver nuggets",
                        r"\bclippers\b", r"houston rockets",
                        r"san antonio spurs", r"oklahoma city thunder",
                        r"\btimberwolves\b", r"cleveland cavaliers",
                        r"indiana pacers", r"atlanta hawks",
                        r"charlotte hornets", r"detroit pistons",
                        r"orlando magic", r"washington wizards",
                        r"toronto raptors", r"brooklyn nets",
                        r"philadelphia 76ers", r"\bsixers\b",
                        r"memphis grizzlies", r"new orleans pelicans",
                        r"sacramento kings", r"utah jazz",
                        r"portland trail blazers", r"kyrie irving",
                        r"lebron james", r"stephen curry",
                        r"giannis antetokounmpo", r"nikola jokic",
                        r"joel embiid", r"jayson tatum", r"kevin durant",
                        r"anthony davis", r"victor wembanyama",
                        r"\bunicaja\b", r"\bbaskonia\b", r"\bjoventut\b",
                        r"valencia basket", r"dreamland gran canaria", r"gran canaria basket",
                        r"\bbreogan\b", r"\bbreogán\b", r"bilbao basket",
                        r"ucam murcia", r"casademont zaragoza",
                        r"panathinaikos", r"olympiacos", r"fenerbahce",
                        r"anadolu efes", r"maccabi", r"zalgiris",
                        r"partizan", r"estrella roja", r"virtus bolonia"]),
        ("ciclismo", [r"ciclismo", r"tour de france", r"vuelta a españa", r"giro de italia"]),
        ("motor", [r"motogp", r"moto gp", r"rally", r"motorsport"]),
        ("futbol", [r"fútbol", r"futbol", r"football", r"soccer", r"laliga",
                    r"premier league", r"champions league", r"serie a",
                    r"bundesliga", r"ligue 1", r"scudetto", r"anfield",
                    r"camp nou", r"santiago bernabeu", r"santiago bernabéu",
                    r"san siro", r"\bmls\b", r"barça", r"\bbarca\b",
                    r"azulgrana", r"golden boy", r"hypermotion",
                    r"primera rfef", r"segunda rfef", r"copa de la reina",
                    r"real madrid",
                    r"atletico", r"atlético", r"\bsevilla\b",
                    r"\bvillarreal\b", r"\bespanyol\b", r"\bgirona\b",
                    r"\bbetis\b", r"\bdortmund\b", r"\bleverkusen\b",
                    r"\bmilan\b", r"juventus", r"man city", r"liverpool"])
    ]
    for deporte, patrones in reglas:
        if any(re.search(patron, texto) for patron in patrones):
            return deporte
    if categoria_base in ("nba", "acb", "euroliga", "baloncesto"):
        return "baloncesto"
    # «general» son los feeds de fútbol sin competición fija (AS
    # sección fútbol, MD rss/futbol, SPORT vía Google con query
    # fútbol, BBC/Sky/Guardian football, ESPN soccer, Jijantes):
    # sin club conocido en el titular, «Dro encuentra una puerta
    # abierta en París» (SPORT, 2026-12-19) salía «deportes» y
    # ocupaba hueco de «Más deportes» con insignia genérica. Los
    # deportes ajenos ya han salido por las reglas de arriba y el
    # baloncesto también; lo que queda en un feed de fútbol es
    # fútbol. ESPN Deportes/BBC Deportes usan categoría
    # «deportes» y no entran aquí.
    if categoria_base in ("general", "laliga", "laliga2", "rfef", "femenino", "champions", "premier", "seriea", "bundesliga", "ligue1", "europa-league", "conference", "argentina", "ligamx", "fichajes", "internacional"):
        return "futbol"
    return "deportes"


def clasificar(medio, titulo, enlace, categoria_base):
    texto = " " + re.sub(r"[-_/]+", " ",
                         " ".join((medio, titulo, enlace)).lower()) + " "
    # Las competiciones africanas no deben confundirse con las competiciones UEFA.
    if re.search(r"caf champions league|african champions league", texto):
        return "internacional"
    # Fútbol base no es LaLiga ni ACB: el Barça rumbo a Gran Canaria
    # para LaLiga FC Futures salía «acb» por «gran canaria» y los
    # horarios del Infantil B salían «laliga» (2026-12-26).
    if re.search(r"futbol base|fútbol base|fc futures|\binfantil\b|\bjuvenil\b|\bcadete\b", texto):
        return "general"
    # Serie A brasileña / Liga Carioca no es la Serie A italiana:
    # «Americano vs Flamengo» (TUDN /brasileno-serie-a/) ocupaba el
    # panel Serie A como página de partido futuro (2026-12-26).
    if re.search(r"brasileno serie a|brasileño serie a|liga carioca|\bflamengo\b", texto):
        return "internacional"
    # El superordenador de LaLiga menciona Champions/Europa League
    # de pasada; la noticia es de LaLiga, no del panel Europa League.
    if "superordenador" in texto and "laliga" in texto:
        return "laliga"

    # Primero identificamos deportes no futbolísticos para evitar que una mención
    # secundaria a LaLiga contamine una noticia de Fórmula 1, tenis o baloncesto.
    deporte_detectado = clasificar_deporte(medio, titulo, enlace, categoria_base)
    if deporte_detectado in ("formula1", "tenis", "ciclismo", "motor"):
        return deporte_detectado
    # Rugby/hockey/boxeo/... no deben heredar la competición de la
    # fuente (el boxeo de Olé salía «argentina» y el NHL «deportes»
    # solo por la categoría base): quedan en el cajón de deportes,
    # con su deporte propio para la insignia de portada.
    if deporte_detectado not in ("futbol", "baloncesto", "deportes"):
        return "deportes"
    # Baloncesto manda sobre las reglas de fútbol de abajo: un Real Madrid
    # de ACB/Euroliga salía como «laliga» y un traspaso NBA como
    # «fichajes», así que la portada (que separa Baloncesto y NBA) no los
    # encontraba nunca en su sección.
    if deporte_detectado == "baloncesto":
        # Apartados distintos NBA, Liga ACB y Euroliga: la categoría de
        # la fuente manda; sin ella, «NBA» en el titular gana a una
        # mención pasada a la ACB/Euroliga (Doncic), Euroliga/EuroLeague
        # marca la competición europea (también por la URL de Eurohoops)
        # y ACB/Liga Endesa marca la liga española.
        if categoria_base in ("acb", "nba", "euroliga"):
            return categoria_base
        if re.search(r"\bnba\b", texto):
            return "nba"
        if re.search(r"euroliga|euroleague", texto):
            return "euroliga"
        if re.search(r"\bacb\b|liga endesa", texto):
            return "acb"
        # Sin la liga en el titular, la franquicia/club inequívoco
        # decide el apartado (Kyrie/Mavericks -> NBA, Unicaja ->
        # ACB, Panathinaikos -> Euroliga); ver clasificar_deporte.
        if re.search(
                r"\bmavericks\b|\blakers\b|\bceltics\b|"
                r"golden state warriors|\bknicks\b|chicago bulls|"
                r"miami heat|phoenix suns|milwaukee bucks|"
                r"denver nuggets|\bclippers\b|houston rockets|"
                r"san antonio spurs|oklahoma city thunder|"
                r"\btimberwolves\b|cleveland cavaliers|"
                r"indiana pacers|atlanta hawks|charlotte hornets|"
                r"detroit pistons|orlando magic|washington wizards|"
                r"toronto raptors|brooklyn nets|philadelphia 76ers|"
                r"\bsixers\b|memphis grizzlies|new orleans pelicans|"
                r"sacramento kings|utah jazz|portland trail blazers|"
                r"kyrie irving|lebron james|stephen curry|"
                r"giannis antetokounmpo|nikola jokic|joel embiid|"
                r"jayson tatum|kevin durant|anthony davis|"
                r"victor wembanyama", texto):
            return "nba"
        if re.search(
                r"panathinaikos|olympiacos|fenerbahce|anadolu efes|"
                r"maccabi|zalgiris|partizan|estrella roja|"
                r"virtus bolonia", texto):
            return "euroliga"
        if re.search(
                r"\bunicaja\b|\bbaskonia\b|\bjoventut\b|"
                r"valencia basket|gran canaria|\bbreogan\b|"
                r"\bbreogán\b|bilbao basket|ucam murcia|"
                r"casademont zaragoza", texto):
            return "acb"
        return "baloncesto"

    # La competición explícita tiene prioridad sobre los clubes mencionados.
    reglas = [
        ("champions", [r"champions league", r"liga de campeones", r"uefa champions"]),
        ("europa-league", [r"europa league", r"uefa europa"]),
        ("conference", [r"conference league"]),
        ("premier", [r"premier league"]),
        # Segunda/RFEF/femenino antes que LaLiga: «Burgos - Girona,
        # en directo | LaLiga Hypermotion» y «Primera RFEF hoy» se
        # pintaban como LaLiga/general (2026-12-19) y la Copa de la
        # Reina caía en el cajón genérico pese a venir en la URL.
        # Sección de AS en la URL (/futbol/segunda/ y
        # /futbol/primera/): sin esto «El Burgos remonta el
        # Girona» salía LaLiga por el club y Joan García/
        # Sarabia/Nervión caían en «general» (2026-12-20:
        # 5 de las 14 general eran de /primera/ y 3 de
        # /segunda/). RFEF/Catalana no heredan la sección.
        ("laliga2", [r"laliga hypermotion", r"segunda division",
                     r"segunda división", r"liga hypermotion",
                     r"as\.com futbol segunda(?! rfef)"]),
        ("rfef", [r"primera rfef", r"segunda rfef", r"\brfef\b"]),
        ("femenino", [r"copa de la reina", r"copa reina", r"liga f\b",
                      r"futbol femenino", r"fútbol femenino",
                      r"one club woman", r"dick kerr ladies",
                      r"\brolfo\b", r"\brolf[öo]\b"]),
        # Copa Libertadores/Sudamericana no es LaLiga: «Alianza
        # Lima anunció la renovación de Esteban Pavez para la
        # Liga 1 y Copa Libertadores 2027» (Infobae vía Google)
        # salía «laliga» porque «la Liga 1» contiene «la liga»
        # (top-100 del 2026-12-26 19:49 UTC).
        ("internacional", [r"copa libertadores",
                           r"copa sudamericana"]),
        ("laliga", [r"laliga", r"la liga(?!\s*1\b)",
                    r"as\.com futbol primera(?! rfef| catalana)"]),
        ("seriea", [r"serie a", r"scudetto", r"calcio"]),
        ("bundesliga", [r"bundesliga"]),
        ("ligue1", [r"ligue 1"]),
        ("argentina", [r"liga argentina", r"boca juniors", r"river plate"]),
        ("ligamx", [r"liga mx", r"club america", r"chivas", r"tigres uanl"]),
        ("nba", [r"\bnba\b"]),
        ("fichajes", [r"fichaje", r"fichajes", r"here we go", r"transfer",
                      r"mercato", r"mercado de pases", r"\bmercado\b",
                      r"\btraspaso\b"])
    ]
    for categoria, patrones in reglas:
        if any(re.search(patron, texto) for patron in patrones):
            return categoria

    # En feeds generales, solo se asignan clubes inequívocos.
    clubes = [
        ("premier", [r"manchester city", r"man city", r"manchester united",
                     r"man united", r"liverpool", r"anfield", r"arsenal",
                     r"chelsea", r"tottenham", r"newcastle", r"aston villa",
                     r"west ham", r"everton", r"brighton", r"bournemouth",
                     r"fulham", r"crystal palace", r"brentford",
                     r"nottingham forest", r"leeds united", r"sunderland",
                     r"wolverhampton", r"\bwolves\b"]),
        ("laliga", [r"real madrid", r"barcelona", r"barça", r"\bbarca\b",
                    r"azulgrana", r"camp nou",
                    r"santiago bernabeu", r"santiago bernabéu",
                    r"atletico de madrid", r"atlético de madrid",
                    r"atletico madrid", r"\batleti\b", r"sevilla fc",
                    r"\bsevilla\b", r"valencia cf", r"real betis",
                    r"\bbetis\b", r"villarreal", r"real sociedad",
                    r"athletic club", r"\bathletic\b", r"\bgirona\b",
                    r"\bespanyol\b", r"celta de vigo", r"\bcelta\b",
                    r"\bosasuna\b", r"\bmallorca\b", r"rayo vallecano",
                    r"\bgetafe\b", r"deportivo alaves", r"\balaves\b",
                    r"\belche\b", r"real oviedo", r"\blevante\b",
                    r"valencia de"]),
        ("seriea", [r"inter de milan", r"inter milan", r"juventus",
                    r"ac milan", r"\bmilan\b", r"san siro", r"\bnapoli\b",
                    r"\broma\b", r"\blazio\b", r"atalanta",
                    r"fiorentina", r"bologna", r"torino", r"udinese"]),
        ("bundesliga", [r"bayern munich", r"bayern de munich", r"\bbayern\b",
                        r"borussia dortmund", r"\bdortmund\b",
                        r"bayer leverkusen", r"\bleverkusen\b",
                        r"rb leipzig", r"\bleipzig\b", r"stuttgart",
                        r"eintracht frankfurt", r"\bfrankfurt\b",
                        r"freiburg", r"wolfsburg", r"monchengladbach",
                        r"mönchengladbach"]),
        ("ligue1", [r"paris saint germain", r"\bpsg\b", r"olympique de marsella",
                    r"\bmarsella\b", r"\bmonaco\b", r"\blille\b",
                    r"olympique de lyon", r"\blyon\b",
                    r"\bniza\b"]),
        ("argentina", [r"boca juniors", r"river plate", r"san lorenzo",
                       r"velez sarsfield", r"rosario central",
                       r"newell", r"estudiantes de la plata",
                       r"racing club", r"independiente de avellaneda"]),
    ]
    for categoria, patrones in clubes:
        if any(re.search(patron, texto) for patron in patrones):
            return categoria

    # «Fútbol internacional» en la URL (Olé/AS/SPORT) manda sobre la
    # categoría base: sin esto, todo Olé sin club conocido salía
    # «argentina» aunque hablara de Europa.
    if "futbol internacional" in texto or "fútbol internacional" in texto \
            or re.search(r"\bmls\b", texto):
        return "internacional"
    if categoria_base and categoria_base != "general":
        return categoria_base
    if "internacional" in texto or "mundial" in texto:
        return "internacional"
    return "general"


def _es_nba(noticia):
    return (str(noticia.get("competicion", "")).lower() == "nba"
            or str(noticia.get("deporte", "")).lower() == "nba")


def _es_acb(noticia):
    return str(noticia.get("competicion", "")).lower() == "acb"


def _es_euroliga(noticia):
    return str(noticia.get("competicion", "")).lower() == "euroliga"


def _es_baloncesto_sin_nba(noticia):
    if _es_nba(noticia) or _es_acb(noticia) or _es_euroliga(noticia):
        return False
    return (str(noticia.get("deporte", "")).lower() == "baloncesto"
            or str(noticia.get("competicion", "")).lower() == "baloncesto")


def seleccionar_top_noticias(noticias, limite=100, cupo_baloncesto=6,
                             cupo_nba=6, cupo_acb=6, cupo_euroliga=6):
    """Top cronológico con hueco garantizado para Baloncesto, NBA, ACB
    y Euroliga (cada apartado con su cupo propio de 6).

    La lista llega ordenada por fecha descendente. El top-100 puramente
    cronológico abarca apenas unas horas de fútbol (2026-12-19: de 15:53
    a 19:06 UTC) y expulsaba siempre al baloncesto, cuyas fuentes
    publican más despacio: ESPN NBA, BBC Baloncesto y Eurohoops
    aportaban 47 candidatas válidas y ninguna sobrevivía al corte, así
    que ambas secciones de portada quedaban vacías/ocultas. Se reservan
    las más recientes de cada sección (las 6 que pinta la portada) y el
    resto del hueco se rellena en orden cronológico, sin pasar de
    `limite` ni desordenar el resultado.
    """
    if limite <= 0:
        return []
    reservadas = set()
    # Fuentes en español primero en el cupo: la sección NBA salía solo
    # con titulares en inglés de ESPN/BBC y Alejandro no la reconocía.
    def _en_espanol(noticia):
        medio = str(noticia.get("medio", "")).strip().lower()
        # El medio ya viene como editor original («AS», no «AS · NBA»):
        # buscar «as ·» dejaba a AS fuera del cupo en español y las 6
        # plazas NBA/ACB las ocupaban siempre Mundo Deportivo/MARCA
        # aunque AS hubiera publicado después. «sport»/«abc» solo como
        # nombre exacto para no colar BBC Sport/Sky Sports.
        if medio in ("as", "diario as", "sport", "abc", "el país",
                     "el pais"):
            return True
        return any(m in medio for m in ("deportes", "as ·", "marca", "acb",
                                        "mundo deportivo", "gigantes"))
    # Calidad potencial dentro del cupo: antes solo mandaban
    # español y fecha, así que el panel Ligue 1 se reservaba con
    # los 3 indirectos de beIN/DAZN más recientes (sin resumen ni
    # foto posibles, 0/3 el 2026-12-19 21:53 UTC) aunque hubiera
    # candidatas directas resumibles en el pool, y el cupo de
    # baloncesto genérico guardaba la única tarjeta sin nada.
    # Puntúa lo que la tarjeta puede llegar a ser tras la pasada
    # de resúmenes/fotos: resumen ya propio e imagen suman, ser
    # resumible suma (lo generará la siguiente pasada), enlace
    # indirecto y host que bloquea sin foto restan. A igual
    # puntuación manda la fecha (la lista llega cronológica y el
    # orden es estable); el español sigue mandando primero.
    def _calidad_cupo(noticia):
        enlace = (noticia.get("enlace") or "").lower()
        host = enlace.split("://", 1)[-1].split("/", 1)[0].split(":", 1)[0]
        puntos = 0
        if noticia.get("resumen_propio"):
            puntos += 3
        if noticia.get("imagen"):
            puntos += 2
        # Sin llamar a motivo_no_resumible: esta función se extrae
        # suelta en tests (test_basket_portada) y debe ser autónoma.
        titulo = (noticia.get("titulo") or "").lower()
        if "news.google." in enlace or "youtube." in enlace \
                or "youtu.be" in enlace:
            motivo = "enlace_indirecto"
        elif any(x in enlace for x in ("/videos/", "/video/", "/galeria",
                                       "/fotos/", "/watch/",
                                       "/multimedia/", "/estadisticas",
                                       "/resultados", "/clasificacion",
                                       "/calendario", "/standings/",
                                       "/stats/", "/season/",
                                       "/round/", "/match/",
                                       "/futbol-catala/", "/home/",
                                       "/articles-video/")) or any(
                x in titulo for x in ("info del partido",
                                      "1x1", "uno por uno",
                                      "biwenger", "superpica",
                                      "primera catalana",
                                      "lliga elit", "live stream",
                                      "mejores fotos", "mejores imágenes",
                                      "mejores imagenes", "a qué hora es",
                                      "a que hora es", "dónde ver",
                                      "tabla de posiciones",
                                      "partidos y tablas",
                                      "así está la clasificación",
                                      "asi esta la clasificacion",
                                      "así queda la clasificación",
                                      "clasificación y puntos")) or \
                titulo.lstrip().startswith(
                    ("clasificación:", "clasificacion:",
                     "portada ", "la portada ")) and (
                    " de hoy" in titulo or "clasificación" in titulo
                    or "clasificacion" in titulo or any(
                        str(_dia) + " de " + _mes in titulo
                        for _dia in range(1, 32) for _mes in (
                            "enero", "febrero", "marzo", "abril",
                            "mayo", "junio", "julio", "agosto",
                            "septiembre", "octubre", "noviembre",
                            "diciembre"))):
            motivo = "video_o_galeria"
        elif "en directo" in titulo or "en vivo" in titulo \
                or "minuto a minuto" in titulo \
                or "live blog" in titulo:
            motivo = "directo_en_vivo"
        else:
            motivo = ""
        if not motivo:
            puntos += 2
        elif motivo == "enlace_indirecto":
            puntos -= 4
        elif motivo in ("video_o_galeria", "pagina_de_datos"):
            puntos -= 1
        elif motivo == "directo_en_vivo" and not noticia.get("imagen") \
                and not noticia.get("resumen_propio"):
            # Directo sin foto ni resumen no se reserva en panel
            # (4 de Premier seguidos el 2026-12-26); puede entrar
            # por relleno con su tope de 2.
            puntos -= 1
        if not noticia.get("imagen") and (
                host.endswith("fcbayern.com")
                or host.endswith("forzafootball.com")):
            # -3 solo para estos dos: con -2 una pieza resumible
            # de fcbayern.com (403 al bot, sin og:image) sin foto
            # sumaba 0 y pasaba el suelo del cupo; el 2026-12-20
            # 00:58 UTC el panel Bundesliga se reservó con 3 del
            # Bayern sin foto y 2 sin resumen. Con -3 queda en
            # -1 y no se reserva (puede entrar por relleno con
            # su tope de 1); si ya trae resumen propio suma 3 y
            # sí entra. El resto de hosts bloqueados conserva
            # -2: espndeportes es la fuente NBA en español y su
            # cupo no debe caer por no traer foto.
            puntos -= 3
        elif not noticia.get("imagen") and (
                host.endswith("sport.es") or host.endswith("dazn.com")
                or host.endswith("beinsports.com")
                or host in ("www.espn.com", "espn.com",
                            "espndeportes.espn.com")):
            puntos -= 2
        return puntos
    def _calidad_reserva(noticia):
        # Calidad 0 sin foto ni resumen es host bloqueado
        # (SPORT/ESPN Deportes 403/sin texto): el suelo >=0 lo
        # reservaba en paneles Bundesliga/Ligue 1 y en Más
        # deportes (3 SPORT y 2 boxeo ESPN sin nada en el
        # top-100 del 2026-12-26 14:41 UTC, 82/100 resúmenes
        # y 93/100 fotos). No se reserva; puede entrar por
        # relleno con su tope de host si falta pool.
        puntos = _calidad_cupo(noticia)
        if puntos > 0:
            return True
        if puntos < 0:
            return False
        if noticia.get("imagen") or noticia.get("resumen_propio"):
            return True
        # ESPN Deportes es la fuente NBA en español: su cupo
        # no cae por no traer foto (como hasta ahora).
        enlace = (noticia.get("enlace") or "").lower()
        return "espndeportes.espn.com" in enlace and str(
            noticia.get("competicion", "")).lower() == "nba"
    orden_cupo = sorted(
        noticias,
        key=lambda n: (0 if _en_espanol(n) else 1, -_calidad_cupo(n)))
    # Frescura de los cupos: 7 días respecto a la noticia más
    # reciente, igual que los paneles de abajo. Sin corte, el cupo
    # de baloncesto reservaba una noticia BBC del 2026-11-21
    # («Harden passes Bryant...») en el top-100 del 2026-12-19:
    # una sección con una noticia de hace un mes es peor que una
    # con menos tarjetas, y el hueco va a noticias de hoy.
    from datetime import datetime as _dt, timedelta as _td, timezone as _tz
    def _fecha(noticia):
        try:
            fecha = _dt.fromisoformat(
                str(noticia.get("fecha", "")).replace("Z", "+00:00"))
        except ValueError:
            return None
        return fecha if fecha.tzinfo else fecha.replace(tzinfo=_tz.utc)
    _fechas = [f for f in (_fecha(n) for n in noticias) if f]
    _corte = max(_fechas) - _td(hours=48) if _fechas else None
    def _fresca(noticia):
        fecha = _fecha(noticia)
        return not (_corte and fecha and fecha < _corte)
    # Suelo de calidad del cupo: reservar una tarjeta indirecta sin
    # foto ni resumen posible (calidad negativa) es peor que dejar
    # el hueco al relleno cronológico; el 2026-12-19 el panel
    # Champions se reservó con 3 así (0/3 resumen, 0/3 foto) porque
    # era lo único etiquetado «champions» en el pool. Con suelo 0
    # entran resumibles/directos con foto y la basura no se reserva.
    for predicado, cupo in ((_es_baloncesto_sin_nba, cupo_baloncesto),
                            (_es_euroliga, cupo_euroliga),
                            (_es_nba, cupo_nba), (_es_acb, cupo_acb)):
        tomadas = 0
        for noticia in orden_cupo:
            if tomadas >= cupo or len(reservadas) >= limite:
                break
            if predicado(noticia) and id(noticia) not in reservadas \
                    and _fresca(noticia) \
                    and _calidad_reserva(noticia):
                reservadas.add(id(noticia))
                tomadas += 1
    # Paneles de competición de portada (Champions/Premier/LaLiga/
    # Serie A/Bundesliga/Ligue 1/Europa League pintan 3 cada uno):
    # sin cupo, el top cronológico los dejaba vacíos en días de liga
    # nacional (2026-12-19 20:19 UTC: Champions 0, Europa League 0,
    # Ligue 1 0 y Serie A 1 en el top-100, con 37 candidatas de
    # Champions y 22 de Serie A en los feeds). Se reservan 3 por
    # panel (2 Conference, sin panel propio grande) solo si son de
    # los últimos 7 días respecto a la noticia más reciente: un
    # panel con una noticia de hace un mes es peor que uno vacío.
    # Frescura de paneles de competición: 4 días, no 7. Con 7 el
    # 2026-12-20 los paneles Bundesliga/Ligue 1/Champions se
    # rellenaban con piezas del 14-15 («Bochum 4-2 Heidenheim»,
    # «Gouiri doblete en el Olympico», Serie A Femminile en
    # Champions) mientras había fútbol de hoy fuera del top-100.
    # Baloncesto y Más deportes conservan 7 días (publican más
    # despacio); un panel con menos de 3 tarjetas frescas es
    # preferible a uno con crónicas de la semana pasada.
    _corte_panel = max(_fechas) - _td(hours=48) if _fechas else None
    for competicion, cupo in (("champions", 3), ("europa-league", 3),
                              ("conference", 2), ("seriea", 3),
                              ("ligue1", 3), ("premier", 3),
                              ("bundesliga", 3)):
        tomadas = 0
        for noticia in orden_cupo:
            if tomadas >= cupo or len(reservadas) >= limite:
                break
            if id(noticia) in reservadas:
                continue
            if str(noticia.get("competicion", "")).lower() != competicion:
                continue
            fecha = _fecha(noticia)
            if _corte_panel and fecha and fecha < _corte_panel:
                continue
            if not _calidad_reserva(noticia):
                continue
            reservadas.add(id(noticia))
            tomadas += 1
    # Panel «Más deportes» de portada (pinta 6): sin cupo dependía
    # del relleno cronológico y el 2026-12-19 solo sobrevivían 4
    # (tenis x2, fútbol americano y un futbolista mal clasificado
    # como «deportes»); hockey y boxeo ni siquiera entraban en el
    # filtro de portada. Se reservan 3 con la misma frescura y
    # suelo de calidad que los paneles de competición: la sección
    # no queda medio vacía y el fútbol/baloncesto conserva el
    # resto del top-100.
    _DEPORTES_MAS = {"formula1", "tenis", "ciclismo", "motor",
                     "futbol-americano", "cricket", "golf", "rugby",
                     "hipica", "hockey", "boxeo", "deportes"}
    tomadas = 0
    for noticia in orden_cupo:
        if tomadas >= 3 or len(reservadas) >= limite:
            break
        if id(noticia) in reservadas:
            continue
        if str(noticia.get("deporte", "")).lower() not in _DEPORTES_MAS:
            continue
        fecha = _fecha(noticia)
        if _corte and fecha and fecha < _corte:
            continue
        # Sin foto no se reserva en Más deportes aunque ya traiga
        # resumen: el 2026-12-26 17:55 UTC las 2 tarjetas de boxeo
        # de ESPN Deportes sin imagen (97/100 fotos) ocupaban 2 de
        # las 3 reservas del panel por delante de piezas con foto,
        # porque «deportes» cuenta como español y ordena antes que
        # Olé/RTVE. Puede entrar por relleno con su tope de host
        # (1 sin foto) y el forzado final la devuelve si falta pool.
        if not noticia.get("imagen"):
            continue
        if not _calidad_reserva(noticia):
            continue
        reservadas.add(id(noticia))
        tomadas += 1
    seleccionadas = set(reservadas)
    # Hosts que responden 403 a la lectura del artículo (SPORT
    # 0/13 con resumen y 0/13 con foto, DAZN 0/2, 2026-12-19) o
    # entregan tan poco texto que nunca resumen (espn.com sin_texto
    # 2/2 y sin foto, titulares en inglés): sin tope ocupan huecos
    # del top-100 con tarjetas sin foto ni resumen (SPORT 8/100 el
    # 2026-12-19 20:19 UTC, todas sin resumen ni imagen) y desplazan
    # noticias que sí pueden llevarlos. Se quedan las más recientes
    # de cada host hasta su tope (las que ya traigan resumen/foto no
    # cuentan) y el resto de huecos va a las siguientes; si no hay
    # candidatas suficientes, se rellena con las apartadas en su
    # orden, sin dejar la portada corta.
    # Topes ajustados con la medición del 2026-12-19 21:53 UTC
    # (75/100 resúmenes, 86/100 fotos): las 14 sin foto eran
    # SPORT 5, DAZN 2, ESPN Deportes 2, beIN 1 e indirectos 4,
    # todos hosts que responden 403/sin texto también a la AMP
    # (fallos_imagen en resumenes_editoriales.json). SPORT 5->3 y
    # DAZN 3->2 dejan hueco a AS/MD con foto sin expulsar a esos
    # medios de la portada; beIN y ESPN Deportes entran en el
    # tope solo por sus tarjetas sin foto (las de NBA con foto de
    # ESPN Deportes no cuentan, como hasta ahora).
    # AS responde 403 al artículo y a la AMP (2026-12-21: 15 de
    # los 32 pendientes eran AS, todos http_fuente 403): con foto
    # del RSS no contaba para el tope de host bloqueado y ocupaba
    # 25/100 huecos, la mayoría sin resumen posible. Tope de 6
    # tarjetas AS sin resumen (las que ya lo traen no cuentan);
    # si no hay candidatas suficientes, la pasada forzada las
    # devuelve y la portada no queda corta.
    TOPES_HOST_BLOQUEADO = {"as.com": 6, "sport.es": 3, "dazn.com": 2,
                            "www.espn.com": 3, "espn.com": 3,
                            "beinsports.com": 1,
                            "espndeportes.espn.com": 1,
                            "fcbayern.com": 1,
                            "forzafootball.com": 1}
    def _host_bloqueado(noticia):
        # Sin urlparse: la función se extrae suelta en tests.
        host = (noticia.get("enlace") or "").lower()
        host = host.split("://", 1)[-1].split("/", 1)[0].split(":", 1)[0]
        # El indirecto de Google esconde el host real: el
        # 2026-12-19 22:06 UTC SPORT metía 5 tarjetas sin foto
        # pese a su tope de 3 (3 directas sport.es + 2 indirectas
        # con medio SPORT). Sin foto, el medio bloqueado cuenta
        # igual aunque el enlace sea de Google News.
        if "news.google." in host:
            medio = str(noticia.get("medio", "")).strip().lower()
            for nombre, bloqueado in (("sport", "sport.es"),
                                      ("dazn", "dazn.com"),
                                      ("bein", "beinsports.com"),
                                      ("espn deportes",
                                       "espndeportes.espn.com")):
                if medio == nombre or medio.startswith(nombre + " "):
                    return bloqueado
            return ""
        for bloqueado in TOPES_HOST_BLOQUEADO:
            # espn.com solo exacto: espndeportes.espn.com es la
            # fuente NBA en español y no debe heredar el tope.
            if host == bloqueado or (
                    bloqueado in ("as.com", "sport.es", "dazn.com",
                                  "beinsports.com", "fcbayern.com",
                                  "forzafootball.com")
                    and host.endswith("." + bloqueado)):
                return bloqueado
        return ""
    conteo_bloqueados = {}
    # El tope cuenta las sin foto aunque ya tengan resumen: el
    # 2026-12-19 21:16 UTC SPORT metía 7 tarjetas sin imagen
    # (3 con resumen editorial no contaban) y la cobertura de
    # fotos se quedaba en 85/100 pese a la pasada de imágenes,
    # porque SPORT/DAZN responden 403 también a la AMP.
    def _cuenta_para_tope(noticia):
        # Sin foto cuenta como hasta ahora; AS/SPORT sin resumen
        # también, aunque traigan foto del RSS: es su bloqueo
        # 403 el que deja la tarjeta incompleta.
        if not noticia.get("imagen"):
            return True
        if noticia.get("resumen_propio"):
            return False
        return _host_bloqueado(noticia) in ("as.com", "sport.es")
    # Las reservadas por cupo también cuentan para el tope: si no,
    # el cupo Premier metía 3 de espn.com y el relleno otras 3.
    for noticia in noticias:
        if id(noticia) in seleccionadas and _cuenta_para_tope(noticia):
            host = _host_bloqueado(noticia)
            if host:
                conteo_bloqueados[host] = conteo_bloqueados.get(host, 0) + 1
    # Enlaces indirectos sin resumen posible (Google News y
    # YouTube): no se pueden resumir y, aunque traigan foto
    # (miniatura del vídeo), no deben ocupar más de 2 huecos
    # del relleno. Antes el tope solo contaba los sin foto y
    # el 2026-12-20 00:24 UTC entraron 3 shorts de Jijantes
    # seguidos sin resumen (beIN ya metía 4 sin foto el
    # 2026-12-19 21:16 UTC).
    def _es_indirecto_sin_resumen(noticia):
        enlace = (noticia.get("enlace") or "").lower()
        return not noticia.get("resumen_propio") and (
            "news.google." in enlace or "youtube." in enlace
            or "youtu.be" in enlace)
    TOPE_INDIRECTOS_SIN_RESUMEN = 2
    conteo_indirectos = sum(
        1 for noticia in noticias
        if id(noticia) in seleccionadas
        and _es_indirecto_sin_resumen(noticia))
    # Vídeos/galerías y páginas de datos/servicio sin resumen
    # posible: 6/100 el 2026-12-19 21:53 UTC (4 vídeo/galería +
    # 2 datos) desplazaban noticias resumibles del relleno. Los
    # directos se quedan fuera del tope (valor en vivo aunque no
    # resuman) y las reservadas por cupo cuentan, como en los
    # topes de host. Si no hay candidatas suficientes, las
    # apartadas rellenan al final en su orden.
    TOPE_NO_RESUMIBLES_SIN_DIRECTO = 3
    def _es_no_resumible_sin_directo(noticia):
        # Autónomo como _calidad_cupo (extracción en tests).
        if noticia.get("resumen_propio"):
            return False
        enlace = (noticia.get("enlace") or "").lower()
        titulo = (noticia.get("titulo") or "").lower()
        if "en directo" in titulo or "en vivo" in titulo \
                or "minuto a minuto" in titulo:
            return False
        return any(x in enlace for x in (
            "/videos/", "/video/", "/galeria", "/fotos/", "/watch/",
            "/multimedia/", "/estadisticas", "/resultados",
            "/clasificacion", "/calendario", "/home/",
            "/standings/", "/stats/",
            "/season/", "/round/", "/futbol-catala/",
            "/home/", "/articles-video/")) or any(
            x in titulo for x in (
                "1x1", "uno por uno", "biwenger", "superpica",
                "primera catalana", "lliga elit", "live stream",
                "mejores fotos", "mejores imágenes", "mejores imagenes",
                "fotogalería", "fotogaleria", "en imágenes",
                "en imagenes", "galería de fotos", "galeria de fotos",
                "a qué hora es", "a que hora es", "horario y dónde ver",
                "horario y donde ver", "dónde ver el", "donde ver el",
                "dónde ver hoy", "donde ver hoy",
                "tabla de posiciones", "partidos y tablas",
                "así está la clasificación", "asi esta la clasificacion",
                "así queda la clasificación",
                "clasificación y puntos", "clasificacion y puntos",
                "clasificación:", "clasificacion:"))
    conteo_no_resumibles = sum(
        1 for noticia in noticias
        if id(noticia) in seleccionadas
        and _es_no_resumible_sin_directo(noticia))
    # Directos sin foto ni resumen: valor en vivo, pero 4 seguidos
    # de MD («Tottenham-Bournemouth, en directo» y tres más de
    # Premier) ocupaban el top-100 sin imagen el 2026-12-26.
    # Tope 2 en el relleno; con foto o resumen no cuentan y las
    # apartadas rellenan al final si falta pool.
    TOPE_DIRECTOS_SIN_CALIDAD = 2
    def _es_directo_sin_calidad(noticia):
        if noticia.get("resumen_propio") or noticia.get("imagen"):
            return False
        titulo = (noticia.get("titulo") or "").lower()
        return ("en directo" in titulo or "en vivo" in titulo
                or "minuto a minuto" in titulo
                or "live blog" in titulo)
    conteo_directos = sum(
        1 for noticia in noticias
        if id(noticia) in seleccionadas
        and _es_directo_sin_calidad(noticia))
    # Equilibrio editorial: un solo medio no debe pasar de 25
    # del top-100 (Mundo Deportivo 38/100 el 2026-12-21, con
    # AS otros 25: dos medios eran 63/100). Las reservadas por
    # cupo cuentan; si no hay candidatas suficientes, la
    # pasada forzada rellena con las apartadas en su orden.
    TOPE_POR_MEDIO = 25
    def _medio_canonico(noticia):
        # «AS» y «Diario AS» son el mismo medio con dos nombres
        # de feed: contaban por separado para el tope de 30
        # (17+7=24 en el top-100 del 2026-12-26). El sufijo de
        # seccion tambien contaba aparte: «Mundo Deportivo»,
        # «Mundo Deportivo · ACB» y «Mundo Deportivo · Euroliga»
        # tenian 25 huecos cada uno y el top-100 del 2026-12-27
        # salio con Mundo Deportivo 39/100 pese al tope, con
        # Relevo ya dentro (5). El medio es lo de antes del
        # separador; la seccion no crea un medio nuevo.
        medio = str(noticia.get("medio", "")).strip().lower()
        medio = medio.split(" · ")[0].strip()
        return "as" if medio in ("as", "diario as") else medio
    conteo_por_medio = {}
    for noticia in noticias:
        if id(noticia) in seleccionadas:
            medio = _medio_canonico(noticia)
            conteo_por_medio[medio] = conteo_por_medio.get(medio, 0) + 1
    # Directos caducados: un «en directo» de hace >3 h respecto a la
    # noticia más reciente ya no es directo (2026-12-19 22:34 UTC:
    # Ceuta-Eibar y Real Sociedad B-Córdoba, de las 17:24 y 19:31
    # UTC, ocupaban 2 huecos sin resumen posible con el partido ya
    # acabado). Se apartan como los no resumibles: solo rellenan si
    # no hay candidatas suficientes. El directo reciente no se toca.
    _ahora_pool = max(_fechas) if _fechas else None
    def _es_directo_caducado(noticia):
        if noticia.get("resumen_propio") or not _ahora_pool:
            return False
        titulo = (noticia.get("titulo") or "").lower()
        if "en directo" not in titulo and "en vivo" not in titulo \
                and "minuto a minuto" not in titulo \
                and "live blog" not in titulo \
                and not titulo.lstrip().startswith("live"):
            return False
        fecha = _fecha(noticia)
        return bool(fecha and _ahora_pool - fecha > _td(hours=3))
    def _pasada(candidatas, forzar=False, respetar_medio=False):
        nonlocal conteo_indirectos, conteo_no_resumibles, conteo_directos
        apartadas = []
        for noticia in candidatas:
            if len(seleccionadas) >= limite:
                break
            if id(noticia) in seleccionadas:
                continue
            host = _host_bloqueado(noticia)
            if not forzar and host \
                    and not (host == "espndeportes.espn.com"
                             and str(noticia.get(
                                 "competicion", "")).lower() == "nba") \
                    and _cuenta_para_tope(noticia) \
                    and not noticia.get("imagen") \
                    and not noticia.get("resumen_propio"):
                # Sin foto ni resumen y host que bloquea: no
                # entra por frescura dentro de su tope, espera
                # como sin calidad posible (3 SPORT + 2 ESPN
                # sin nada el 2026-12-26); el forzado final la
                # devuelve si falta pool.
                apartadas.append(noticia)
                continue
            if not forzar and host and _cuenta_para_tope(noticia) \
                    and conteo_bloqueados.get(host, 0) \
                    >= TOPES_HOST_BLOQUEADO[host]:
                apartadas.append(noticia)
                continue
            if not forzar and _es_indirecto_sin_resumen(noticia) \
                    and not noticia.get("imagen"):
                # Indirecto sin foto ni resumen posible: tarjeta
                # vacía que no entra por frescura aunque esté dentro
                # de su tope (PrimerTiempo.CO de Copa Libertadores
                # en el top-100 del 2026-12-26 17:55 UTC, 1 de las
                # 3 sin imagen). Espera tras el resto reciente como
                # las demás sin calidad posible; el forzado final la
                # devuelve si falta pool.
                apartadas.append(noticia)
                continue
            if not forzar and _es_indirecto_sin_resumen(noticia) \
                    and conteo_indirectos \
                    >= TOPE_INDIRECTOS_SIN_RESUMEN:
                apartadas.append(noticia)
                continue
            if not forzar \
                    and _es_no_resumible_sin_directo(noticia) \
                    and conteo_no_resumibles \
                    >= TOPE_NO_RESUMIBLES_SIN_DIRECTO:
                apartadas.append(noticia)
                continue
            if not forzar and _es_directo_caducado(noticia):
                apartadas.append(noticia)
                continue
            if not forzar and _es_directo_sin_calidad(noticia) \
                    and conteo_directos >= TOPE_DIRECTOS_SIN_CALIDAD:
                apartadas.append(noticia)
                continue
            medio = _medio_canonico(noticia)
            if (not forzar or respetar_medio) \
                    and conteo_por_medio.get(medio, 0) \
                    >= TOPE_POR_MEDIO:
                apartadas.append(noticia)
                continue
            if host and _cuenta_para_tope(noticia):
                conteo_bloqueados[host] = \
                    conteo_bloqueados.get(host, 0) + 1
            if _es_indirecto_sin_resumen(noticia):
                conteo_indirectos += 1
            if _es_no_resumible_sin_directo(noticia):
                conteo_no_resumibles += 1
            if _es_directo_sin_calidad(noticia):
                conteo_directos += 1
            conteo_por_medio[medio] = conteo_por_medio.get(medio, 0) + 1
            seleccionadas.add(id(noticia))
        return apartadas
    # Relleno por frescura: con la caducidad de 48 h el pool
    # fresco es de ~196 candidatas y 78 indirectas; el relleno
    # único apartaba el fútbol de hoy (SPORT/DAZN/Google sin
    # foto) y bajaba hasta directas de baloncesto de hace
    # 36-48 h (ACB 25/NBA 20/Euroliga 19 y LaLiga 5 en local el
    # 2026-12-20). Primero lo de las últimas 24 h con sus
    # topes, luego sus apartadas frescas, y solo después lo
    # de 24-48 h: la calidad manda entre frescas, la
    # actualidad manda sobre la calidad vieja.
    # Matiz tanda 290: con los topes nuevos (30 por medio, AS
    # sin resumen) las frescas con topes ya no llenan 100 y la
    # pasada forzada de apartadas frescas reintroducía SPORT
    # indirecto sin foto por encima de su tope (7 SPORT sin
    # foto ni resumen e imágenes 94->87 el 2026-12-21) antes
    # de mirar el resto de 24-48 h, que sí trae resumibles
    # con foto. Orden nuevo: frescas con topes, resto con
    # topes y solo al final las apartadas sin calidad posible;
    # si aun así falta, la portada no queda corta.
    _corte_relleno = _ahora_pool - _td(hours=24) \
        if _ahora_pool else None
    def _es_fresca_relleno(noticia):
        fecha = _fecha(noticia)
        return bool(fecha and _corte_relleno
                    and fecha >= _corte_relleno)
    frescas = [n for n in noticias if _es_fresca_relleno(n)]
    resto = [n for n in noticias if not _es_fresca_relleno(n)]
    # Las apartadas frescas resumibles (directa que puede
    # llevar resumen/foto, apartada solo por un tope) conservan
    # la prioridad de frescura sobre lo de 24-48 h; las
    # apartadas sin calidad posible (indirecto Google/YouTube
    # sin resumen, vídeo/galería/datos, directo caducado)
    # esperan tras el resto reciente: son las que hundían la
    # cobertura de imagen. Lo de más de 48 h (en producción ya
    # caducó antes de seleccionar) solo rellena al final.
    def _sin_calidad_posible(noticia):
        # Host bloqueado que cuenta para su tope (SPORT sin foto,
        # AS sin resumen: 403 al artículo) tampoco es «resumible
        # fresca»: la pasada forzada la reintroducía por encima
        # del tope antes de mirar el resto de 24-48 h (SPORT 5
        # sin foto ni resumen pese a tope 3 el 2026-12-26 14:26
        # UTC, con 78/100 resúmenes y 90/100 fotos). Espera tras
        # el resto reciente como las demás sin calidad posible;
        # si falta pool, el forzado final la devuelve igual.
        return (_es_indirecto_sin_resumen(noticia)
                or _es_no_resumible_sin_directo(noticia)
                or _es_directo_caducado(noticia)
                or _es_directo_sin_calidad(noticia)
                or bool(_host_bloqueado(noticia)
                        and _cuenta_para_tope(noticia)))
    apartadas_frescas = _pasada(frescas)
    # Respetando el tope por medio: forzarlas sin el dejaba
    # Mundo Deportivo en 36/100 pese al tope de 25 (top-100
    # del 2026-12-27, 91 resumenes y 97 fotos), porque las
    # frescas resumibles apartadas solo por el tope entraban
    # antes de mirar el resto de 24-48 h de otros medios.
    apartadas_medio = _pasada(
        [n for n in apartadas_frescas
         if not _sin_calidad_posible(n)], forzar=True,
        respetar_medio=True)
    _corte_resto = _ahora_pool - _td(hours=48) if _ahora_pool else None
    resto_reciente = [
        n for n in resto
        if not _corte_resto or not _fecha(n)
        or _fecha(n) >= _corte_resto]
    resto_viejo = [n for n in resto if n not in resto_reciente]
    apartadas_resto = _pasada(resto_reciente)
    # Las apartadas solo por el tope por medio rellenan al
    # final si falta pool de otros medios: sin esto los
    # paneles quedaban cortos cuando un medio dominaba.
    # Primero se fuerza respetando el tope con TODAS las
    # candidatas restantes (sin calidad, resto y viejas):
    # meter antes las apartadas por tope dejaba Mundo
    # Deportivo en 34/100 en vivo el 2026-12-28 pese a
    # haber pool de otros medios. Solo si aun asi falta
    # pool se salta el tope para no dejar la portada corta.
    _restantes = (apartadas_medio
                  + [n for n in apartadas_frescas
                     if _sin_calidad_posible(n)]
                  + apartadas_resto)
    _pasada(_restantes, forzar=True, respetar_medio=True)
    _pasada(_restantes + resto_viejo, forzar=True)
    return [noticia for noticia in noticias
            if id(noticia) in seleccionadas][:limite]


# Conservamos el último estado para detectar caídas y recuperaciones entre ejecuciones.
try:
    with open("noticias.json", "r", encoding="utf-8") as archivo_anterior:
        datos_anteriores = json.load(archivo_anterior)
except (OSError, json.JSONDecodeError):
    datos_anteriores = {}

ENLACES_RESUELTOS_GOOGLE = compactar_cache_google(
    datos_anteriores.get("enlaces_resueltos_google", {}))
INTENTOS_RESOLUCION_GOOGLE = compactar_cache_google(
    datos_anteriores.get("intentos_resolucion_google", {}))

estados_anteriores = {
    item.get("medio"): item.get("estado")
    for item in datos_anteriores.get("fuentes", [])
    if isinstance(item, dict) and item.get("medio")
}
resumenes_editoriales_anteriores = {
    item.get("enlace"): item.get("resumen_propio")
    for item in datos_anteriores.get("noticias", [])
    if isinstance(item, dict) and item.get("enlace") and item.get("resumen_propio")
}
# La imagen ya conseguida (RSS u og:image del artículo) no se pierde si
# el RSS de la siguiente pasada deja de traerla para el mismo enlace.
imagenes_anteriores = {
    item.get("enlace"): item.get("imagen")
    for item in datos_anteriores.get("noticias", [])
    if isinstance(item, dict) and item.get("enlace") and item.get("imagen")
}

# Registro editorial independiente: permite añadir resúmenes sin tocar el recolector.
try:
    with open("resumenes_editoriales.json", "r", encoding="utf-8") as archivo_editorial:
        registro_editorial = json.load(archivo_editorial)
except (OSError, json.JSONDecodeError):
    registro_editorial = {"resumenes": []}

resumenes_aprobados = {}
for item in registro_editorial.get("resumenes", []):
    if not isinstance(item, dict):
        continue
    enlace = str(item.get("enlace", "")).strip()
    texto = re.sub(r"\s+", " ", str(item.get("resumen_propio", ""))).strip()
    if enlace.startswith(("https://", "http://")) and 80 <= len(texto) <= 450:
        resumenes_aprobados[enlace] = texto

alertas_anteriores = datos_anteriores.get("historial_alertas", [])
if not isinstance(alertas_anteriores, list):
    alertas_anteriores = []

noticias = []
vistos = set()
titulares_vistos = set()
descartadas_duplicadas = 0
descartadas_sin_fecha = 0
estadisticas = []

# Dos fases: primero se recogen las candidatas de todos los feeds
# (con los filtros baratos) y después se procesan en orden
# prioritario (ordenar_candidatas: baloncesto primero, luego la más
# reciente). Procesar fuente a fuente en orden de lista dejaba a
# NBA/ACB sin presupuesto de resolución de Google News y, por tanto,
# sin resumen propio ni foto. Las estadísticas se publican en el
# orden de FUENTES, como hasta ahora.
candidatas = []
estadisticas_por_indice = {}
contadores_por_indice = {}

for indice_fuente, fuente in enumerate(FUENTES):
    medio = fuente["medio"]
    url = fuente["url"]

    try:
        respuesta = SESION.get(url, timeout=25, headers={"User-Agent": "PelotaCalienteBot/1.0 (+https://github.com/alextheswimer2000-hub/pelota-caliente)"})
        respuesta.raise_for_status()
        feed = feedparser.parse(respuesta.content)

        if getattr(feed, "bozo", False) and not feed.entries:
            detalle = str(getattr(feed, "bozo_exception", "RSS inválido"))[:220]
            print(f"RSS mal formado en {medio}: {detalle}")
            estadisticas_por_indice[indice_fuente] = {
                "medio": medio,
                "noticias": 0,
                "estado": "RSS no válido",
                "detalle": detalle
            }
            continue

        if not feed.entries:
            print(f"Sin noticias: {medio}")
            estadisticas_por_indice[indice_fuente] = {
                "medio": medio,
                "noticias": 0,
                "estado": "Sin noticias o RSS no disponible"
            }
            continue

        for entrada in feed.entries[:30]:
            titulo = entrada.get("title", "").strip()
            enlace = entrada.get("link", "").strip()

            if not titulo or not enlace:
                continue
            if titulo_es_generico(titulo):
                print(f"Titular genérico descartado en {medio}: {titulo}")
                continue
            if titulo_es_pagina_partido(titulo):
                print(f"Página de partido descartada en {medio}: {titulo}")
                continue
            if titulo_es_pagina_datos(titulo, enlace):
                print(f"Página de datos descartada en {medio}: {titulo}")
                continue
            if titular_probablemente_ingles(titulo, enlace):
                print(f"Titular en inglés descartado para mantener la portada en español: {titulo}")
                continue

            # Solo admitimos enlaces web normales y titulares con contenido.
            destino = urlparse(enlace)
            if destino.scheme not in ("http", "https") or not destino.netloc:
                continue
            fecha = fecha_noticia(entrada)
            if not fecha:
                descartadas_sin_fecha += 1
                continue

            candidatas.append({
                "indice_fuente": indice_fuente,
                "fuente": fuente,
                "categoria": fuente["categoria"],
                "entrada": entrada,
                "titulo": titulo,
                "enlace": enlace,
                "fecha": fecha,
                "medio_publicacion": fuente_publicacion(entrada, medio),
            })

    except Exception as error:
        print(f"Error en {medio}: {error}")

        estadisticas_por_indice[indice_fuente] = {
            "medio": medio,
            "noticias": 0,
            "estado": "Error",
            "detalle": str(error)[:220]
        }

for candidata in ordenar_candidatas(candidatas):
    fuente = candidata["fuente"]
    medio = fuente["medio"]
    url = fuente["url"]
    entrada = candidata["entrada"]
    titulo = candidata["titulo"]
    fecha = candidata["fecha"]
    medio_publicacion = candidata["medio_publicacion"]

    enlace_original = enlace_publicacion(
        candidata["enlace"], fuente["categoria"])
    # Re-filtro tras resolver Google News: el primer filtro ve el
    # enlace indirecto (news.google.com) y no la edición real; así
    # se coló el «Game Analysis» de espn.com el 2026-12-19 21:08
    # UTC pese a la regla de fuente en inglés. Con el destino ya
    # resuelto, BBC/Guardian/Sky/ESPN.com/Eurohoops /en/ caen aquí.
    if titular_probablemente_ingles(titulo, enlace_original) or \
            titulo_es_pagina_partido(titulo) or \
            titulo_es_pagina_datos(titulo, enlace_original):
        print(f"Titular en inglés descartado tras resolver el enlace: {titulo}")
        continue
    # Dedup tras resolver Google News: dos RSS distintos pueden
    # apuntar al mismo artículo (antes entraba dos veces y una
    # copia quedaba sin resumen). El sufijo " - MEDIO" tampoco
    # debe convertir el mismo titular en dos noticias.
    titulo_sin_medio = re.sub(
        r"\s*[-|]\s*" + re.escape(medio_publicacion) + r"$", "",
        titulo, flags=re.IGNORECASE,
    ).strip() or titulo
    clave = clave_titulo(titulo_sin_medio)
    canonico = enlace_canonico(enlace_original)
    if canonico in vistos or (clave and clave in titulares_vistos):
        descartadas_duplicadas += 1
        continue

    vistos.add(canonico)
    if clave:
        titulares_vistos.add(clave)

    titular = titular_breve(titulo_sin_medio)
    resumen_propio = resumenes_aprobados.get(enlace_original) or resumenes_editoriales_anteriores.get(enlace_original)
    if resumen_es_previa_caducada(titular, resumen_propio):
        # Previa caducada reutilizada por URL: fuera, que el
        # generador redacte la crónica con el resultado.
        resumen_propio = None
    if resumen_propio and ("1x1" in titular.lower()
                           or "uno por uno" in titular.lower()):
        # Resumen de 1x1 ya guardado: inventaba hechos (ver
        # motivo_no_resumible); la tarjeta va sin resumen.
        resumen_propio = None

    competicion_noticia = clasificar(
        medio, titular, enlace_original, fuente["categoria"])
    deporte_noticia = clasificar_deporte(
        medio, titular, enlace_original, fuente["categoria"])
    if deporte_noticia == "deportes" and competicion_noticia in (
            "laliga", "premier", "champions", "seriea", "bundesliga",
            "ligue1", "europa-league", "conference", "argentina",
            "ligamx", "fichajes"):
        deporte_noticia = "futbol"
    noticia = {
        "titulo": titular,
        "medio": medio_publicacion,
        "enlace": enlace_original,
        "fecha": fecha,
        "competicion": competicion_noticia,
        "deporte": deporte_noticia,
        "tipo_contenido": tipo_contenido_noticia(
            enlace_original, titular,
            fuente["categoria"] == "fichajes"
            or competicion_noticia == "fichajes")
    }
    # Descripción del RSS ya leída, solo como material interno
    # de respaldo para el generador cuando el artículo responde
    # 403 (AS/SPORT): no se publica en noticias.json (se retira
    # tras seleccionar el top y va a descripciones_rss.json,
    # archivo de trabajo no versionado).
    if not resumen_propio:
        descripcion_rss = limpiar_resumen(entrada)
        if len(descripcion_rss) >= 180:
            noticia["_descripcion_rss"] = descripcion_rss
    imagen = extraer_imagen(entrada, url, enlace_original) or url_imagen_valida(
        imagenes_anteriores.get(enlace_original))
    if imagen:
        noticia["imagen"] = imagen

    if resumen_propio:
        noticia["resumen_propio"] = resumen_propio
    noticias.append(noticia)

    # El resumen propio se conserva entre sincronizaciones por URL original.
    contadores_por_indice[candidata["indice_fuente"]] = \
        contadores_por_indice.get(candidata["indice_fuente"], 0) + 1

for indice_fuente, fuente in enumerate(FUENTES):
    if indice_fuente in estadisticas_por_indice:
        estadisticas.append(estadisticas_por_indice[indice_fuente])
        continue
    contador = contadores_por_indice.get(indice_fuente, 0)
    # BBC/Sky/Guardian/Eurohoops-en publican en inglés y el
    # filtro de portada en español los deja a 0 por diseño:
    # contarlos como incidencia dejaba 9 alertas permanentes
    # (2026-12-19) que tapaban las caídas reales de fuentes
    # en español. Siguen en «fuentes» con su estado honesto.
    if contador:
        estado = "Correcto"
    elif fuente.get("idioma") == "en":
        estado = "Sin titulares en español (fuente en inglés)"
    else:
        estado = "Sin titulares válidos"
    estadisticas.append({
        "medio": fuente["medio"],
        "noticias": contador,
        "estado": estado
    })
    print(f"{fuente['medio']}: {contador} noticias válidas ({estado})")


# Detectamos incidencias nuevas y recuperaciones respecto a la ejecución anterior.
ESTADOS_CON_INCIDENCIA = {
    "Error", "RSS no válido", "Sin noticias o RSS no disponible",
    "Sin titulares válidos"
}
alertas_nuevas = []
for fuente_estado in estadisticas:
    medio = fuente_estado.get("medio")
    estado_actual = fuente_estado.get("estado", "Sin estado")
    estado_anterior = estados_anteriores.get(medio)
    if estado_actual in ESTADOS_CON_INCIDENCIA and estado_anterior not in ESTADOS_CON_INCIDENCIA:
        alertas_nuevas.append({
            "fecha": datetime.now(timezone.utc).isoformat(),
            "tipo": "incidencia",
            "medio": medio,
            "estado": estado_actual,
            "detalle": fuente_estado.get("detalle", "")
        })
    elif estado_actual == "Correcto" and estado_anterior in ESTADOS_CON_INCIDENCIA:
        alertas_nuevas.append({
            "fecha": datetime.now(timezone.utc).isoformat(),
            "tipo": "recuperacion",
            "medio": medio,
            "estado": "Correcto",
            "detalle": "La fuente vuelve a responder con noticias válidas."
        })

# 25 (antes 50): el historial solo lo lee salud-fuentes y
# ocupaba 13,7 KB de los 155 KB de noticias.json que baja
# la portada (medido 2026-12-27).
historial_alertas = (alertas_nuevas + alertas_anteriores)[:25]
incidencias_activas = [
    {
        "medio": item.get("medio"),
        "estado": item.get("estado"),
        "detalle": item.get("detalle", "")
    }
    for item in estadisticas
    if item.get("estado") in ESTADOS_CON_INCIDENCIA
]

# Caducidad 48 h (pedido 2026-12-20): piezas de hace 3-4 días
# (beIN Ligue 1/Champions/Bundesliga del 16-18) rellenaban los
# cupos de panel con resumen y foto mientras fútbol de hoy
# quedaba fuera. Un panel con menos tarjetas frescas es
# preferible a uno con noticias caducadas; el top-100 puede
# quedar por debajo de 100 si no hay 100 frescas, y se mide
# tal cual, sin rellenar con viejas.
ahora = datetime.now(timezone.utc)
limite_antiguedad = ahora - timedelta(hours=48)

def dentro_del_periodo(noticia):
    try:
        fecha = datetime.fromisoformat(noticia["fecha"].replace("Z", "+00:00"))
        if fecha.tzinfo is None:
            fecha = fecha.replace(tzinfo=timezone.utc)
        return limite_antiguedad <= fecha.astimezone(timezone.utc) <= ahora
    except (KeyError, TypeError, ValueError):
        return False

_antes_caducidad = len(noticias)
noticias = [noticia for noticia in noticias if dentro_del_periodo(noticia)]
caducadas_descartadas = _antes_caducidad - len(noticias)
if caducadas_descartadas:
    print(f"Noticias caducadas (>48 h) descartadas: "
          f"{caducadas_descartadas}")
noticias.sort(key=lambda noticia: noticia["fecha"], reverse=True)
noticias, directos_duplicados_descartados = deduplicar_directos(noticias)
noticias, casi_identicas_descartadas = deduplicar_casi_identicas(noticias)
if casi_identicas_descartadas:
    print(f"Noticias casi idénticas descartadas: "
          f"{casi_identicas_descartadas}")
if directos_duplicados_descartados:
    print(f"Directos/vídeos duplicados del mismo partido descartados: "
          f"{directos_duplicados_descartados}")

noticias = seleccionar_top_noticias(noticias)

descripciones_rss = {}
for noticia in noticias:
    descripcion_rss = noticia.pop("_descripcion_rss", "")
    if descripcion_rss and not noticia.get("resumen_propio") \
            and noticia.get("enlace"):
        descripciones_rss[noticia["enlace"]] = descripcion_rss
with open("descripciones_rss.json", "w", encoding="utf-8") as archivo:
    json.dump(descripciones_rss, archivo, ensure_ascii=False)

# Cola editorial: prioriza actualidad y deja fuera lo que ya tiene resumen aprobado.
pendientes_todas = [n for n in noticias if not n.get("resumen_propio")]
cola_editorial = [
    {
        "titulo": noticia.get("titulo", ""),
        "medio": noticia.get("medio", ""),
        "enlace": noticia.get("enlace", ""),
        "fecha": noticia.get("fecha"),
        "competicion": noticia.get("competicion", ""),
        "deporte": noticia.get("deporte", ""),
        "estado": "pendiente_de_redaccion",
        "resumible_auto": not motivo_no_resumible(
            noticia.get("enlace", ""), noticia.get("titulo", "")),
        "motivo_no_resumible": motivo_no_resumible(
            noticia.get("enlace", ""), noticia.get("titulo", "")) or None,
    }
    # Primero las resumibles de baloncesto, luego el resto de
    # resumibles; directos/vídeos al final.
    for noticia in sorted(
        pendientes_todas,
        key=lambda n: (
            1 if motivo_no_resumible(n.get("enlace", ""), n.get("titulo", "")) else 0,
            0 if es_noticia_baloncesto(n) else 1),
    )
][:20]

# Diagnóstico de resúmenes con la misma forma y reglas que
# generar_resumenes_ia.py: antes el recolector lo borraba al regenerar
# noticias.json y su contador de resumibles divergía del generador.
# total = con_resumen_propio + pendientes_resumibles + no_resumibles.
_con_resumen = sum(1 for noticia in noticias if noticia.get("resumen_propio"))
_no_resumibles = {}
for _noticia in noticias:
    if not _noticia.get("resumen_propio"):
        _motivo = motivo_no_resumible(_noticia.get("enlace", ""), _noticia.get("titulo", ""))
        if _motivo:
            _no_resumibles[_motivo] = _no_resumibles.get(_motivo, 0) + 1
_pendientes_resumibles = sum(
    1 for noticia in noticias
    if not noticia.get("resumen_propio")
    and not motivo_no_resumible(noticia.get("enlace", ""), noticia.get("titulo", ""))
)
_diagnostico_anterior = datos_anteriores.get("diagnostico_resumenes") or {}
_denominador = _con_resumen + _pendientes_resumibles
diagnostico_resumenes = {
    "actualizado": datetime.now(timezone.utc).isoformat(),
    "total": len(noticias),
    "con_resumen_propio": _con_resumen,
    "pendientes_total": len(noticias) - _con_resumen,
    "pendientes_resumibles": _pendientes_resumibles,
    "no_resumibles_auto": _no_resumibles,
    "no_resumibles_total": sum(_no_resumibles.values()),
    "cobertura_sobre_resumibles_pct": (
        round(100 * _con_resumen / _denominador, 1) if _denominador else None),
    # La última ejecución del generador se conserva tal cual: el
    # recolector no debe inventar ni borrar ese dato.
    "ultima_ejecucion": _diagnostico_anterior.get("ultima_ejecucion"),
    "baloncesto_por_competicion": baloncesto_por_competicion(noticias),
}

datos = {
    "ultima_actualizacion": datetime.now(timezone.utc).isoformat(),
    "total_noticias": len(noticias),
    "total_con_resumen_propio": _con_resumen,
    "pendientes_de_resumen": len(noticias) - _con_resumen,
    "pendientes_resumibles_auto": _pendientes_resumibles,
    "diagnostico_resumenes": diagnostico_resumenes,
    # Mismo diagnóstico que publica generar_resumenes_ia.py: el
    # recolector no debe borrarlo al regenerar noticias.json.
    "diagnostico_imagenes": {
        "actualizado": datetime.now(timezone.utc).isoformat(),
        "total": len(noticias),
        "con_imagen": sum(1 for noticia in noticias if noticia.get("imagen")),
        "sin_imagen": sum(1 for noticia in noticias if not noticia.get("imagen")),
    },
    "duplicados_descartados": descartadas_duplicadas,
    "directos_duplicados_descartados": directos_duplicados_descartados,
    "casi_identicas_descartadas": casi_identicas_descartadas,
    "sin_fecha_descartadas": descartadas_sin_fecha,
    "caducadas_48h_descartadas": caducadas_descartadas,
    "fuentes": estadisticas,
    "incidencias_activas": incidencias_activas,
    "historial_alertas": historial_alertas,
    # 200 (antes 500): la cache era 61 KB de los 155 KB de
    # noticias.json y el frontend no la usa; las piezas caducan
    # a las 48 h y el presupuesto es 12 resoluciones por pasada,
    # 200 entradas recientes sobran (ahorro ~45 KB, ~11 KB gzip).
    "enlaces_resueltos_google": dict(list(ENLACES_RESUELTOS_GOOGLE.items())[-200:]),
    "intentos_resolucion_google": dict(list(INTENTOS_RESOLUCION_GOOGLE.items())[-200:]),
    "noticias": noticias
}

with open("noticias.json", "w", encoding="utf-8") as archivo:
    json.dump(datos, archivo, ensure_ascii=False, indent=2)

with open("cola_editorial.json", "w", encoding="utf-8") as archivo:
    json.dump({
        "ultima_actualizacion": datetime.now(timezone.utc).isoformat(),
        "total_pendientes": len(pendientes_todas),
        "en_cola": len(cola_editorial),
        "instrucciones": "Redactar 2-3 frases originales tras contrastar la publicación enlazada. No copiar el RSS ni inventar datos.",
        "noticias": cola_editorial
    }, archivo, ensure_ascii=False, indent=2)

print("--------------------------------")
print(f"Total de noticias: {len(noticias)}")
print(f"Con resumen propio: {datos['total_con_resumen_propio']}")
print(f"Pendientes de resumen: {datos['pendientes_de_resumen']}")
print(f"Noticias descartadas por no tener fecha verificable: {descartadas_sin_fecha}")
print("--------------------------------")
