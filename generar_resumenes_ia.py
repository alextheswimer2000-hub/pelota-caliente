"""Resúmenes editoriales propios a partir del artículo original enlazado.

Pipeline (cada 15 min desde GitHub Actions):
- Lee la publicación original y pide a Cloudflare AI 2-3 frases
  originales en español. Solo si el artículo y su AMP responden
  401/403/429 o entregan poco texto (AS/SPORT, 2026-12-21: 15 de
  32 pendientes por http_fuente 403) se usa como material la
  descripción del RSS ya leída por el recolector
  (descripciones_rss.json, no versionado), con los mismos
  validadores de copia literal y cifras; el resumen queda
  marcado fuente_texto=rss en el registro. Sin descripción
  suficiente no se inventa nada: queda pendiente.
- Solo publica si valida longitud, cierre de frase, que no haya copia
  literal (8 palabras seguidas del original) y que toda cifra del
  resumen aparezca en el titular o en el texto original, también
  cuando la cifra va escrita en palabras («tres goles», «thirty»)
  en cualquiera de los dos textos.
- Segunda pasada: si tras escanear los pendientes no se completa la
  cuota, se reintentan en la misma ejecución los artículos que
  fallaron validación o salieron no publicables, con instrucción
  guiada por el motivo, antes de darlos por descartados.
- Escanea pendientes hasta completar la cuota de resúmenes de la
  ejecución (no un lote fijo que se desperdicia con medios que bloquean),
  con memoria de fallos y espera por URL para no atascarse siempre en
  los mismos artículos.
- Guarda de forma incremental y atómica tras cada resumen: un corte de
  la ejecución no pierde lo ya generado.
- Publica diagnóstico honesto en noticias.json (cobertura sobre
  resumibles, motivos de descarte), sin inventar resúmenes para
  directos/vídeos/enlaces indirectos.
- Si sobra cuota tras escanear los pendientes nuevos, reintenta al
  final los que están en espera (los más antiguos primero, con suelo
  mínimo entre intentos): antes se saltaban siempre y una ejecución
  podía revisar 0 artículos con 17 resumibles en espera (2026-12-19).
- La cuota se gasta primero en baloncesto (NBA/ACB/Euroliga),
  luego en fútbol; otros deportes (cricket, hípica, NFL...) solo
  si sobra. Igual en la pasada de fotos, en los reintentos en
  espera y en la cola editorial: NBA/ACB salían 0/6 con resumen y
  foto el 2026-12-19 porque sus enlaces de Google News nunca se
  resolvían (presupuesto del recolector) y, una vez resueltos,
  competían en igualdad con 73 noticias de fútbol.
- Al leer el artículo original aprovecha su og:image para rellenar la
  foto de la noticia si el RSS no traía ninguna (58/100 con imagen).
- Si el medio responde 401/403/429 (SPORT/AS/El Periódico, 2026-12-19:
  16 de SPORT sin resumen ni foto) o entrega poco texto, prueba la
  versión AMP del MISMO artículo en el mismo dominio
  (?outputType=amp, /amp): es la página ligera del propio editor, no
  un espejo de terceros, y los validadores no cambian.
- Pasada de imágenes: directos/vídeos y noticias ya resumidas sin foto
  nunca se visitaban (37/100 sin imagen); se busca su og:image con
  tope por ejecución y memoria de fallos propia.
- La cola editorial se regenera en cada guardado: antes quedaba con
  los pendientes de antes de generar (47 frente a 45 reales).
"""
import json
import os
import re
import time
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

import requests


CLOUDFLARE_ACCOUNT_ID = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
CLOUDFLARE_API_TOKEN = os.getenv("CLOUDFLARE_API_TOKEN", "").strip()
MODELO = os.getenv("CLOUDFLARE_AI_MODEL", "@cf/zai-org/glm-4.7-flash").strip()
# El workflow fija valores conservadores; el suelo garantiza cobertura
# sin editar el workflow (sin permiso de la integración).
MAX_RESUMENES_POR_EJECUCION = max(10, int(os.getenv("MAX_RESUMENES_IA", "6")))
# Intentos (artículos revisados) por ejecución: se sigue escaneando
# hasta generar la cuota, en vez de parar en un lote fijo de 16.
MAX_ARTICULOS_A_REVISAR = max(40, int(os.getenv("MAX_ARTICULOS_IA", "8")))
MAX_SEGUNDOS_EJECUCION = max(120, int(os.getenv("MAX_SEGUNDOS_IA", "480")))
TIMEOUT = (6, 12)
# 350: con meta+entradilla de medios que dan poco HTML (ESPN) ya hay
# material verificable; los validadores de cifras/copia siguen mandando.
MIN_TEXTO_ORIGINAL = 350
# Horas de espera antes de reintentar una URL según el motivo de fallo.
# Cortas a propósito: la portada rota en horas y una espera de 12 h
# dejaba fuera de cobertura artículos aún vigentes (2026-12-19: 15 de
# 16 pendientes resumibles estaban en espera, 12 por http_fuente).
# Los pendientes en espera se escanean al final, así que reintentar
# antes no desplaza a los artículos nuevos.
ESPERA_HORAS = {
    # 1 h (antes 2): el 2026-12-19 21:08 UTC había 16 resumibles
    # en espera y solo 67/100 con resumen; la portada rota en
    # horas y esperar 2 h dejaba fuera artículos aún vigentes.
    # Los 403 siguen con suelo de 3 h en puede_reintentar.
    "sin_texto": 1,
    "http_fuente": 1,
    "no_publicable": 12,
    "validacion": 1,
    "error": 1,
}
# Reintento al final de la ejecución si sobra cuota: suelo mínimo desde
# el último fallo para no martillear a un medio que bloquea (403) ni
# gastar IA en un no_publicable, y tope por ejecución.
MAX_REINTENTOS_EN_ESPERA = 8
# Pasada de imágenes sin foto: tope por ejecución y espera tras fallo
# (un 403 de SPORT no debe reintentarse cada 15 min solo por la foto).
# 16 (antes 10): sin foto quedaban 16/100 el 2026-12-19 21:08 UTC
# y la pasada no alcanzaba a revisarlas todas en una ejecución.
MAX_IMAGENES_POR_EJECUCION = 16
ESPERA_IMAGEN_HORAS = 6
SUELO_REINTENTO_HORAS = 0.75
SUELO_REINTENTO_BLOQUEO_HORAS = 3
# Version de la via de lectura del articulo. La 4 añade la foto
# del cuerpo del artículo (primer <img> editorial grande en
# article/main/figure) cuando no hay og:image ni JSON-LD:
# fcbayern.com no declara og:image y el panel Bundesliga salía
# 0/3 en foto el 2026-12-20 00:05 UTC pese a llevar fotos en el
# texto. La 3 añade foto desde
# link image_src, meta itemprop y JSON-LD (solo og/twitter dejaba
# 84/100 con imagen el 2026-12-19). La 2 es la que ante un
# 401/403/429 o poco texto prueba la AMP del propio medio (PR #132).
# Un fallo de lectura registrado con una via anterior no impone
# espera: SPORT/AS llevaban horas en espera por el 403 de la pagina
# normal y la AMP, que es la via nueva, ni se llegaba a probar
# (2026-12-19 20:00 CET: SPORT 15/15 sin resumen ni foto tras #132).
# Los fallos de IA (no_publicable/validacion) si conservan su espera:
# cambiar la via de lectura no cambia lo que el modelo ya rechazo.
# La 5 añade el respaldo de descripción RSS ante 403/sin texto:
# los fallos http_fuente registrados con la vía 4 no imponen
# espera, para que AS/SPORT se reintenten ya con el respaldo.
VIA_LECTURA = 5
MOTIVOS_LECTURA = ("http_fuente", "sin_texto", "error")
RUIDO_PARRAFO = (
    "cookies", "suscríbete", "suscribete", "sigue leyendo", "publicidad",
    "lee también", "lee tambien", "te puede interesar", "newsletter",
    "acepta las", "política de privacidad", "politica de privacidad",
)


class CuotaIA(Exception):
    """Cloudflare AI devolvió 429: parar la ejecución, no es fallo de la fuente."""


class ExtractorArticulo(HTMLParser):
    """Extrae texto editorial de párrafos, metadatos y datos estructurados."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parrafos = []
        self.actual = []
        self.en_parrafo = False
        self.meta = []
        self.en_script = False
        self.script_actual = []
        self.scripts = []
        self.amp_url = ""
        self.imagen = ""
        self.pila = []
        self.imagenes_cuerpo = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            nombre = (attrs.get("property") or attrs.get("name") or "").lower()
            contenido = attrs.get("content", "").strip()
            if nombre in ("og:description", "description", "twitter:description") and contenido:
                self.meta.append(contenido)
            if nombre in ("og:image", "og:image:secure_url",
                          "twitter:image", "twitter:image:src",
                          "image") \
                    and contenido and not self.imagen:
                self.imagen = contenido
        if tag == "link" and "amphtml" in (attrs.get("rel") or "").lower():
            self.amp_url = (attrs.get("href") or "").strip()
        # Foto declarada por el propio medio sin og:image:
        # <link rel="image_src"> (WordPress y otros CMS).
        if tag == "link" and "image_src" in (attrs.get("rel") or "").lower() \
                and (attrs.get("href") or "").strip() and not self.imagen:
            self.imagen = attrs["href"].strip()
        if tag in ("img", "source"):
            self._candidata_cuerpo(tag, attrs)
        if tag not in ("meta", "link", "img", "source", "br", "hr",
                       "input", "area", "base", "col", "embed",
                       "track", "wbr"):
            self.pila.append(tag)
        if tag == "script":
            tipo = (attrs.get("type") or "").lower()
            # ESPN incrusta el artículo en window['__espnfitt__'] = {...}
            # sin type JSON (salía «sin_texto»); __NEXT_DATA__ lleva id.
            # Se captura todo script sin src y _textos_estructurados
            # solo acepta bloques que parsean como JSON/asignación.
            if not attrs.get("src") and (
                    "ld+json" in tipo or tipo == "application/json"
                    or not tipo or "javascript" in tipo):
                self.en_script = True
                self.script_actual = []
        if tag in ("p", "h2"):
            self.en_parrafo = True
            self.actual = []

    def _candidata_cuerpo(self, tag, attrs):
        """Foto editorial del cuerpo si el medio no declara og:image.

        Solo <img>/<source> grandes dentro del artículo: fuera
        logos, iconos, avatares, escudos, sprites y miniaturas.
        La foto es la del propio medio enlazado, igual que la
        og:image; no se busca en terceros ni se copia el archivo.
        """
        url = ""
        for campo in ("src", "data-src", "data-original",
                      "data-lazy-src"):
            valor = (attrs.get(campo) or "").strip()
            if valor and not valor.startswith("data:"):
                url = valor
                break
        ancho = 0
        for campo in ("srcset", "data-srcset"):
            for parte in (attrs.get(campo) or "").split(","):
                trozos = parte.strip().split()
                if len(trozos) >= 2 and trozos[1].endswith("w"):
                    try:
                        candidato = int(float(trozos[1][:-1]))
                    except ValueError:
                        continue
                    if candidato > ancho:
                        ancho, url = candidato, trozos[0]
        if not url or url.startswith("data:"):
            return
        baja = url.lower()
        if baja.split("?")[0].endswith((".svg", ".gif")):
            return
        ruido = ("logo", "icon", "avatar", "sprite", "placeholder",
                 "default.", "pixel", "tracking", "badge", "escudo",
                 "crest", "/autor", "author")
        marca = " ".join(str(attrs.get(c) or "") for c in
                         ("class", "id", "alt")).lower()
        if any(r in baja for r in ruido) or any(
                r in marca for r in ("logo", "icon", "avatar",
                                     "autor", "author", "escudo")):
            return
        try:
            ancho_attr = int(float(attrs.get("width") or 0))
        except (TypeError, ValueError):
            ancho_attr = 0
        ancho = max(ancho, ancho_attr)
        if 0 < ancho < 300:
            return
        try:
            alto = int(float(attrs.get("height") or 0))
        except (TypeError, ValueError):
            alto = 0
        if 0 < alto < 150:
            return
        puntos = 0
        if any(t in self.pila for t in ("article", "main")):
            puntos += 50
        if any(t in self.pila for t in ("figure", "picture")):
            puntos += 20
        if ancho >= 800:
            puntos += 20
        elif ancho >= 400:
            puntos += 10
        if any(r in marca for r in ("hero", "lead", "principal",
                                    "article", "noticia")):
            puntos += 10
        self.imagenes_cuerpo.append(
            (puntos, -len(self.imagenes_cuerpo), url))

    def imagen_cuerpo(self):
        if not self.imagenes_cuerpo:
            return ""
        return max(self.imagenes_cuerpo)[2]

    def handle_data(self, data):
        if self.en_script:
            self.script_actual.append(data)
            return
        limpio = re.sub(r"\s+", " ", data).strip()
        if limpio and self.en_parrafo:
            self.actual.append(limpio)

    def handle_endtag(self, tag):
        if tag in self.pila:
            while self.pila and self.pila[-1] != tag:
                self.pila.pop()
            if self.pila:
                self.pila.pop()
        if tag == "script" and self.en_script:
            self.scripts.append("".join(self.script_actual))
            self.script_actual = []
            self.en_script = False
        if tag in ("p", "h2") and self.en_parrafo:
            texto = re.sub(r"\s+", " ", " ".join(self.actual)).strip()
            if len(texto) >= 35 and not any(r in texto.lower() for r in RUIDO_PARRAFO):
                self.parrafos.append(texto)
            self.actual = []
            self.en_parrafo = False


def _textos_estructurados(scripts):
    """articleBody/body/text de JSON-LD y JSON incrustado (__NEXT_DATA__, etc.)."""
    textos = []

    def recoger(objeto, profundidad=0):
        if profundidad > 8 or len(textos) > 20:
            return
        if isinstance(objeto, dict):
            for clave, valor in objeto.items():
                if clave.lower() in ("articlebody", "body", "text", "content",
                                     "description", "abstract", "summary") and isinstance(valor, str):
                    limpio = re.sub(r"<[^>]+>", " ", valor)
                    limpio = re.sub(r"\s+", " ", limpio).strip()
                    if len(limpio) >= 250:
                        textos.append(limpio)
                elif isinstance(valor, (dict, list)):
                    recoger(valor, profundidad + 1)
        elif isinstance(objeto, list):
            for elemento in objeto[:50]:
                recoger(elemento, profundidad + 1)

    for bloque in scripts:
        if len(bloque) > 1_500_000:
            continue
        bloque = bloque.strip()
        # Asignaciones tipo window['__espnfitt__'] = {...}; o
        # var __NEXT_DATA__ = {...}: se queda el objeto JSON.
        if not bloque.startswith(("{", "[")):
            coincidencia = re.search(r"=\s*([\{\[].*)\s*;?\s*$",
                                     bloque, re.DOTALL)
            if not coincidencia:
                continue
            bloque = coincidencia.group(1).rstrip(";")
        try:
            recoger(json.loads(bloque))
        except (json.JSONDecodeError, TypeError):
            continue
    return textos


def _imagen_estructurada(scripts):
    """Foto del JSON-LD del propio medio (image/thumbnailUrl).

    Último recurso si no hay og:image ni image_src: muchos CMS
    solo declaran la foto en el bloque estructurado del artículo.
    """
    def buscar(objeto, profundidad=0):
        if profundidad > 8:
            return ""
        if isinstance(objeto, dict):
            for clave, valor in objeto.items():
                if clave.lower() in ("image", "thumbnailurl",
                                     "thumbnail_url"):
                    if isinstance(valor, str) and valor.startswith(
                            ("https://", "http://")):
                        return valor
                    if isinstance(valor, dict):
                        url = valor.get("url") or valor.get("contentUrl")
                        if isinstance(url, str) and url.startswith(
                                ("https://", "http://")):
                            return url
                    if isinstance(valor, list):
                        for elemento in valor:
                            encontrada = buscar(
                                {"image": elemento}, profundidad + 1)
                            if encontrada:
                                return encontrada
                elif isinstance(valor, (dict, list)):
                    encontrada = buscar(valor, profundidad + 1)
                    if encontrada:
                        return encontrada
        elif isinstance(objeto, list):
            for elemento in objeto[:50]:
                encontrada = buscar(elemento, profundidad + 1)
                if encontrada:
                    return encontrada
        return ""

    for bloque in scripts:
        if len(bloque) > 1_500_000:
            continue
        bloque = bloque.strip()
        if not bloque.startswith(("{", "[")):
            coincidencia = re.search(r"=\s*([\{\[].*)\s*;?\s*$",
                                     bloque, re.DOTALL)
            if not coincidencia:
                continue
            bloque = coincidencia.group(1).rstrip(";")
        try:
            encontrada = buscar(json.loads(bloque))
        except (json.JSONDecodeError, TypeError):
            continue
        if encontrada:
            return encontrada
    return ""


def variantes_amp(url):
    """Versiones AMP del mismo artículo en el mismo dominio.

    Prensa Ibérica (SPORT, El Periódico) y PRISA (AS) sirven la AMP
    con ?outputType=amp; otros editores usan sufijo /amp. Nunca se
    cambia de dominio ni de artículo.
    """
    partes = urlparse(url)
    if partes.scheme not in ("http", "https") or not partes.netloc:
        return []
    if "outputtype=amp" in (partes.query or "").lower() \
            or partes.path.rstrip("/").endswith("/amp"):
        return []
    base = f"{partes.scheme}://{partes.netloc}{partes.path}"
    variantes = [base + "?outputType=amp",
                 base.rstrip("/") + "/amp"]
    return [v for v in variantes if v != url]


def obtener_texto_original(url, _es_amp=False):
    """Texto del artículo; ante bloqueo o poco texto, su AMP.

    Un 403 del medio (SPORT/AS) dejaba la noticia sin resumen y sin
    foto para siempre. La AMP es la versión ligera del propio editor:
    si también falla, se relanza el error original y el diagnóstico
    (http_fuente/sin_texto) queda como estaba.
    """
    try:
        texto, detalle, imagen = _obtener_texto_original(url, _es_amp)
    except requests.HTTPError as error:
        codigo = error.response.status_code if error.response is not None else 0
        if _es_amp or codigo not in (401, 403, 429):
            raise
        for variante in variantes_amp(url):
            try:
                texto, detalle, imagen = _obtener_texto_original(
                    variante, _es_amp=True)
            except requests.RequestException:
                continue
            if len(texto) >= MIN_TEXTO_ORIGINAL or imagen:
                return texto, detalle, imagen
        raise
    if not _es_amp and len(texto) < MIN_TEXTO_ORIGINAL:
        for variante in variantes_amp(url):
            try:
                texto_amp, detalle_amp, imagen_amp = \
                    _obtener_texto_original(variante, _es_amp=True)
            except requests.RequestException:
                continue
            if len(texto_amp) > len(texto):
                return texto_amp, detalle_amp, imagen_amp or imagen
            if imagen_amp and not imagen:
                imagen = imagen_amp
    return texto, detalle, imagen


def _obtener_texto_original(url, _es_amp=False):
    host = (urlparse(url).hostname or "").lower()
    if not host or host.endswith("google.com") or host.endswith("news.google.com"):
        return "", "El enlace no apunta directamente al medio original.", ""

    respuesta = requests.get(
        url,
        timeout=TIMEOUT,
        allow_redirects=True,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; PelotaCalienteBot/1.0; +https://pelotacaliente.es/)",
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.5",
        },
    )
    respuesta.raise_for_status()
    if "html" not in respuesta.headers.get("content-type", "").lower():
        return "", "La publicación no ofrece una página HTML legible.", ""
    if not respuesta.encoding or respuesta.encoding.lower() == "iso-8859-1":
        respuesta.encoding = respuesta.apparent_encoding or "utf-8"

    parser = ExtractorArticulo()
    parser.feed(respuesta.text[:2_000_000])
    parrafos, vistos = [], set()
    for parrafo in parser.parrafos:
        clave = parrafo.lower()
        if clave not in vistos:
            vistos.add(clave)
            parrafos.append(parrafo)
    texto = "\n".join(parrafos)

    textos_json = _textos_estructurados(parser.scripts)
    if len(texto) < MIN_TEXTO_ORIGINAL and textos_json:
        texto = max(textos_json, key=len) + "\n" + texto
    if len(texto) < MIN_TEXTO_ORIGINAL:
        # La descripción meta solo se acepta como contenido de la página
        # original, nunca se utiliza el texto descriptivo del RSS.
        # og/twitter/description suelen repetir lo mismo: se combinan solo
        # las distintas (sin que una contenga a otra) para sumar material.
        metas = []
        for meta in sorted(parser.meta, key=len, reverse=True):
            if not any(meta.lower() in otra.lower() for otra in metas):
                metas.append(meta)
        descripcion = " ".join(metas)
        if len(descripcion) >= 140:
            texto = descripcion + "\n" + texto
    if len(texto) < MIN_TEXTO_ORIGINAL and parser.amp_url and not _es_amp:
        # Versión AMP del mismo artículo: mismo medio, texto más limpio.
        amp = urljoin(respuesta.url, parser.amp_url)
        if amp != respuesta.url:
            try:
                texto_amp, _, imagen_amp = _obtener_texto_original(amp, _es_amp=True)
                if len(texto_amp) > len(texto):
                    return (texto_amp[:12000], amp,
                        imagen_amp or parser.imagen
                        or parser.imagen_cuerpo())
            except requests.RequestException:
                pass
    imagen = (parser.imagen
              or _imagen_estructurada(parser.scripts)
              or parser.imagen_cuerpo())
    imagen = urljoin(respuesta.url, imagen) if imagen else ""
    return texto[:12000], respuesta.url, imagen


MIN_DESCRIPCION_RSS = 180


def descripcion_rss_valida(descripcion, titulo):
    """Descripción RSS aprovechable como material de resumen.

    Debe traer hechos más allá del titular: si solo lo repite
    (Google News suele traer «titular - medio») no vale, porque
    resumirla sería inventar. Se exige longitud y que la
    mayoría de sus palabras no sean las del titular.
    """
    texto = re.sub(r"\s+", " ", str(descripcion or "")).strip()
    if len(texto) < MIN_DESCRIPCION_RSS:
        return ""
    palabras = _palabras(texto)
    del_titular = set(_palabras(titulo))
    nuevas = [w for w in palabras if w not in del_titular]
    if len(nuevas) < 18:
        return ""
    return texto[:2000]


def cargar_descripciones_rss(ruta="descripciones_rss.json"):
    """Material interno del recolector; sin archivo, sin respaldo."""
    try:
        with open(ruta, "r", encoding="utf-8") as archivo:
            datos = json.load(archivo)
    except (OSError, json.JSONDecodeError):
        return {}
    return datos if isinstance(datos, dict) else {}


def imagen_original_valida(url):
    """og:image aprovechable: http(s), ni vídeo ni placeholder."""
    url = (url or "").strip()
    if not url.startswith(("https://", "http://")):
        return ""
    ruta = url.lower().split("?")[0]
    if ruta.endswith((".mp4", ".webm", ".mov", ".m3u8")):
        return ""
    if ruta.endswith(("/default.jpg", "/default.jpeg", "/default.png",
                      "/placeholder.jpg", "/placeholder.png")):
        return ""
    return url


def _palabras(texto):
    normalizado = unicodedata.normalize("NFKD", (texto or "").lower())
    normalizado = "".join(c for c in normalizado if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+", normalizado)


def hay_copia_literal(resumen, original, n=8):
    """True si el resumen reproduce n palabras seguidas del original."""
    palabras_resumen = _palabras(resumen)
    if len(palabras_resumen) < n:
        return False
    original_norm = " " + " ".join(_palabras(original)) + " "
    for i in range(len(palabras_resumen) - n + 1):
        if " " + " ".join(palabras_resumen[i:i + n]) + " " in original_norm:
            return True
    return False


# Cifras escritas en palabras (español e inglés, porque el original
# puede venir en inglés y el resumen siempre va en español). Se excluyen
# «un/una» (artículos) para no rechazar resúmenes por gramática.
_UNIDADES = {
    "cero": 0, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5,
    "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10,
    "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15,
    "dieciseis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19,
    "veinte": 20, "veintiuno": 21, "veintiuna": 21, "veintiun": 21,
    "veintidos": 22, "veintitres": 23,
    "veinticuatro": 24, "veinticinco": 25, "veintiseis": 26,
    "veintisiete": 27, "veintiocho": 28, "veintinueve": 29,
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20,
}
_DECENAS = {
    "treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60,
    "setenta": 70, "ochenta": 80, "noventa": 90,
    "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}
_CENTENAS = {
    "cien": 100, "ciento": 100, "doscientos": 200, "trescientos": 300,
    "cuatrocientos": 400, "quinientos": 500, "seiscientos": 600,
    "setecientos": 700, "ochocientos": 800, "novecientos": 900,
    "doscientas": 200, "trescientas": 300, "cuatrocientas": 400,
    "quinientas": 500, "seiscientas": 600, "setecientas": 700,
    "ochocientas": 800, "novecientas": 900,
    "hundred": 100,
}
_MULTIPLICADORES = {"mil": 1000, "thousand": 1000,
                    "millon": 1000000, "millones": 1000000,
                    "million": 1000000, "millions": 1000000}
# Ordinales y colectivos deportivos frecuentes: cuentan como cifra.
_ORDINALES = {
    "primero": 1, "primera": 1, "segundo": 2, "segunda": 2,
    "tercero": 3, "tercera": 3, "cuarto": 4, "cuarta": 4,
    "quinto": 5, "quinta": 5, "sexto": 6, "sexta": 6,
    "septimo": 7, "septima": 7, "octavo": 8, "octava": 8,
    "noveno": 9, "novena": 9, "decimo": 10, "decima": 10,
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5,
    "doblete": 2, "triplete": 3, "brace": 2, "docena": 12,
    "hattrick": 3, "poker": 4, "manita": 5,
}


def _cifras_en_palabras(texto):
    """Valores numéricos escritos en palabras, con compuestos.

    «treinta y cinco» -> 35, «ciento veinte mil» -> 120000,
    «thirty-five» -> 35. Solo se aceptan secuencias bien formadas:
    una palabra suelta de decena/centena también cuenta («treinta»).
    """
    palabras = _palabras(texto)
    # Frases que no son una cifra que haya que respaldar: el periodo
    # del partido, el nombre de la competición y el «por ciento»
    # (la cifra es el 50 de «50 por ciento», no un 100 inventado).
    # «media docena» y «hat-trick» se reducen a su colectivo.
    limpias = []
    i = 0
    while i < len(palabras):
        par = tuple(palabras[i:i + 2])
        if par in (("primera", "parte"), ("segunda", "parte"),
                   ("primera", "mitad"), ("segunda", "mitad"),
                   ("primer", "tiempo"), ("segundo", "tiempo"),
                   ("first", "half"), ("second", "half"),
                   ("primera", "division"), ("segunda", "division"),
                   ("primera", "federacion"), ("segunda", "federacion"),
                   ("primera", "rfef"), ("segunda", "rfef"),
                   ("por", "ciento"), ("por", "cien")):
            i += 2
            continue
        if par == ("media", "docena"):
            limpias.append("seis")
            i += 2
            continue
        if par == ("hat", "trick"):
            limpias.append("hattrick")
            i += 2
            continue
        limpias.append(palabras[i])
        i += 1
    palabras = limpias
    valores = set()
    i = 0
    while i < len(palabras):
        palabra = palabras[i]
        if palabra in _ORDINALES:
            valores.add(str(_ORDINALES[palabra]))
            i += 1
            continue
        if palabra not in _UNIDADES and palabra not in _DECENAS \
                and palabra not in _CENTENAS and palabra not in _MULTIPLICADORES:
            i += 1
            continue
        if palabra in _MULTIPLICADORES and palabra not in ("mil", "thousand"):
            # «millones de euros» sin cantidad es vago, no un millón
            # exacto: no debe exigir respaldo de 1000000. Con cantidad
            # delante («un millón», «medio millón») sí es cifra.
            anterior = palabras[i - 1] if i else ""
            if anterior in ("un", "una", "uno", "one"):
                valores.add(str(_MULTIPLICADORES[palabra]))
            elif anterior in ("medio", "media"):
                valores.add(str(_MULTIPLICADORES[palabra] // 2))
            i += 1
            continue
        total = 0
        actual = 0
        consumidas = 0
        j = i
        while j < len(palabras):
            w = palabras[j]
            if w in _CENTENAS:
                actual = (actual or 1) * _CENTENAS[w] if w == "hundred" \
                    else actual + _CENTENAS[w]
            elif w in _DECENAS:
                actual += _DECENAS[w]
            elif w in _UNIDADES:
                actual += _UNIDADES[w]
            elif w in _MULTIPLICADORES:
                total += (actual or 1) * _MULTIPLICADORES[w]
                actual = 0
            elif w in ("un", "una") and consumidas:
                # «treinta y una jornadas» / «cuarenta y un millones»:
                # el artículo solo suma dentro de un compuesto.
                actual += 1
            elif w in ("y", "and") and consumidas and j + 1 < len(palabras) \
                    and (palabras[j + 1] in _UNIDADES
                         or palabras[j + 1] in ("un", "una")):
                j += 1
                continue
            else:
                break
            consumidas += 1
            j += 1
        if consumidas:
            valores.add(str(total + actual))
            i = j
        else:
            i += 1
    return valores


def _valor_numero(bruto):
    """Valor de una cifra con separadores es/en.

    «1.000» y «1,000» son mil; «35,5» y «35.5» son 35.5. Antes
    «1,000 fans» del original respaldaba solo el 1 y «35.5 million»
    se leía como 355 millones.
    """
    if "," in bruto and "." in bruto:
        if bruto.rfind(",") > bruto.rfind("."):
            return float(bruto.replace(".", "").replace(",", "."))
        return float(bruto.replace(",", ""))
    if "," in bruto:
        if re.fullmatch(r"\d{1,3}(,\d{3})+", bruto):
            return float(bruto.replace(",", ""))
        return float(bruto.replace(",", "."))
    if "." in bruto and re.fullmatch(r"\d{1,3}(\.\d{3})+", bruto):
        return float(bruto.replace(".", ""))
    return float(bruto)


def _cifras(texto):
    # «35 millones» / «120 mil»: el multiplicador en palabra se aplica
    # a la cifra, para que case con «treinta y cinco millones».
    def _aplicar(match):
        bruto, palabra = match.group(1), _palabras(match.group(2))[0]
        valor = _valor_numero(bruto)
        return str(int(valor * _MULTIPLICADORES[palabra]))

    texto = re.sub(
        r"(\d+(?:[.,]\d+)*)\s+(millones|millon|mil|millions|million|thousand)\b",
        _aplicar, texto or "", flags=re.IGNORECASE)
    cifras = set()
    for bruto in re.findall(r"\d+(?:[.,]\d+)*", texto or ""):
        try:
            numero = _valor_numero(bruto)
        except ValueError:
            continue
        cifras.add(str(int(numero)) if numero == int(numero) else str(numero))
    return cifras | _cifras_en_palabras(texto)


def validar_resumen(texto, titulo, original):
    """Devuelve (ok, motivo). Sin copiar y sin cifras inventadas."""
    if not 80 <= len(texto) <= 450:
        return False, "longitud"
    if not re.search(r"[.!?]", texto):
        return False, "sin_cierre"
    if hay_copia_literal(texto, original):
        return False, "copia_literal"
    if resumen_es_previa_caducada(titulo, texto):
        return False, "previa_caducada"
    respaldadas = _cifras(titulo) | _cifras(original)
    if _cifras(texto) - respaldadas:
        return False, "cifras_sin_respaldo"
    return True, ""


def _limpiar_salida(texto):
    texto = re.sub(r"\s+", " ", str(texto or "")).strip()
    texto = re.sub(r"^```(?:\w+)?\s*|\s*```$", "", texto).strip()
    texto = re.sub(r"^(resumen|titular)\s*:\s*", "", texto, flags=re.IGNORECASE)
    if len(texto) >= 2 and texto[0] in "\"'«" and texto[-1] in "\"'»":
        texto = texto[1:-1].strip()
    return texto


def generar_resumen(titulo, medio, url, texto_original, instruccion_extra=""):
    endpoint = (
        "https://api.cloudflare.com/client/v4/accounts/"
        + CLOUDFLARE_ACCOUNT_ID + "/ai/run/" + MODELO
    )
    prompt = f"""Eres el redactor de Pelota Caliente, un periódico deportivo en español de España.
Redacta SIEMPRE en español de España, aunque la publicación original esté en otro idioma.
Escribe un resumen editorial ORIGINAL de 2 o 3 frases (entre 80 y 450 caracteres).
Usa exclusivamente los hechos que aparecen en el texto de la publicación original.
No copies frases ni sigas la estructura del artículo. No inventes datos, cifras, fechas,
posiciones de jugadores, lesiones, acuerdos ni declaraciones. No traduzcas literalmente:
explica los hechos con redacción periodística natural en español. Atribuye las declaraciones.
Si el texto no permite resumir con seguridad, responde exactamente NO_PUBLICABLE.
Devuelve únicamente el resumen, sin título, comillas ni etiquetas.
{instruccion_extra}
Titular: {titulo}
Medio: {medio}
URL original: {url}

Texto extraído de la publicación original:
{texto_original}
"""
    payload = {
        "messages": [
            {"role": "system", "content": "Eres un redactor deportivo riguroso. No inventes hechos."},
            {"role": "user", "content": prompt},
        ],
        "chat_template_kwargs": {"enable_thinking": False},
        "max_completion_tokens": 500,
        "temperature": 0.2,
    }
    respuesta = requests.post(
        endpoint,
        headers={"Authorization": "Bearer " + CLOUDFLARE_API_TOKEN},
        json=payload,
        timeout=(8, 25),
    )
    if respuesta.status_code == 429:
        raise CuotaIA("Cloudflare AI: límite temporal alcanzado")
    respuesta.raise_for_status()
    datos = respuesta.json()
    if not datos.get("success", False):
        raise ValueError(str(datos.get("errors", "Cloudflare AI no ha confirmado la generación"))[:300])
    resultado = datos.get("result", {})
    contenido = resultado.get("response") if isinstance(resultado, dict) else ""
    if not contenido and isinstance(resultado, dict):
        elecciones = resultado.get("choices") or []
        if elecciones and isinstance(elecciones[0], dict):
            primera = elecciones[0]
            mensaje = primera.get("message") or {}
            delta = primera.get("delta") or {}
            contenido = (
                (mensaje.get("content") if isinstance(mensaje, dict) else "")
                or (delta.get("content") if isinstance(delta, dict) else "")
                or primera.get("text")
                or primera.get("content")
                or ""
            )
    if isinstance(contenido, list):
        contenido = " ".join(
            parte.get("text", "") for parte in contenido
            if isinstance(parte, dict) and parte.get("type") == "text"
        )
    texto = _limpiar_salida(contenido)
    if not texto:
        print("Cloudflare respondió sin texto editorial.")
        return "", "sin_respuesta"
    if texto.upper().startswith("NO_PUBLICABLE"):
        return "", "no_publicable"
    return texto, ""


def motivo_no_resumible(noticia):
    """'' si se puede resumir; si no, el motivo (no consume intentos)."""
    enlace = (noticia.get("enlace") or "").lower()
    titulo = (noticia.get("titulo") or "").lower()
    if not enlace:
        return "sin_enlace"
    if "news.google." in enlace or "youtube." in enlace or "youtu.be" in enlace:
        return "enlace_indirecto"
    if any(p in enlace for p in ("/videos/", "/video/", "/galeria", "/fotos/",
                                 "/watch/", "/multimedia/", "/articles-video/",
                                 "/fotorrelato",
                                 "/fotogaleria", "/galerias/")):
        return "video_o_galeria"
    if titulo.lstrip().startswith(("las imágenes del", "las imágenes de",
                                   "las imagenes del", "las imagenes de",
                                   "las fotos del", "las fotos de",
                                   "el fotorrelato", "fotorrelato")):
        return "video_o_galeria"
    if any(p in enlace for p in ("/estadisticas", "/resultados", "/clasificacion", "/calendario", "/home/", "/standings/", "/stats/", "/season/", "/round/")):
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
    # Espejo del recolector: ficha de partido /match/ (Forza
    # Football) no es una crónica resumible.
    if "/match/" in enlace or "info del partido" in titulo:
        return "pagina_de_datos"
    if any(p in titulo for p in ("tabla de posiciones",
                                  "clasificación y puntos",
                                  "clasificacion y puntos",
                                  "partidos y tablas",
                                  "resultados, partidos y tablas")):
        return "pagina_de_datos"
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
        if any(p in titulo for p in ("ambos anotan", "arco en cero",
                                      "más de 2.5", "mas de 2.5",
                                      "over 2.5")):
            return "pagina_de_datos"

    # Espejo del recolector: galerías/servicio anunciados en el
    # titular no gastan cuota IA (salían sin_texto).
    if any(p in titulo for p in ("mejores fotos", "mejores imágenes",
                                  "mejores imagenes", "fotogalería",
                                  "fotogaleria", "en imágenes",
                                  "en imagenes", "galería de fotos",
                                  "galeria de fotos")):
        return "video_o_galeria"
    if any(p in titulo for p in ("a qué hora es", "a que hora es",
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
    if any(p in enlace for p in ("/live/", "minuto-a-minuto",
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

def es_baloncesto(noticia):
    """NBA, ACB y Euroliga (competición «baloncesto») de la portada."""
    return (str(noticia.get("competicion", "")).lower()
            in ("nba", "acb", "baloncesto", "euroliga")
            or str(noticia.get("deporte", "")).lower()
            in ("baloncesto", "nba"))


def prioridad_resumen(noticia):
    """Orden de gasto de la cuota IA: baloncesto, fútbol, resto.

    Antes fútbol y baloncesto empataban a 0 y mandaba el orden de
    la lista (cronológico, dominado por el fútbol): con cuota de
    10 por ejecución, las NBA/ACB recién resueltas podían esperar
    varias pasadas detrás de LaLiga. Son como mucho 18 de 100, así
    que priorizarlas no deja sin resumen al fútbol más de una
    pasada.
    """
    if es_baloncesto(noticia):
        return 0
    deporte = (noticia.get("deporte") or "").lower()
    if deporte == "futbol":
        return 1
    if deporte in ("deportes", "general", ""):
        return 2
    return 3


def baloncesto_por_competicion(noticias):
    """Diagnóstico honesto NBA/ACB/Euroliga: resumen y foto por liga.

    Espejo de la misma función en actualizar_noticias.py para que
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


def _guardar_json(ruta, datos):
    temporal = ruta + ".tmp"
    with open(temporal, "w", encoding="utf-8") as archivo:
        json.dump(datos, archivo, ensure_ascii=False, indent=2)
        archivo.write("\n")
    os.replace(temporal, ruta)


def construir_cola_editorial(noticias):
    """Cola con la misma forma que escribe actualizar_noticias.py.

    Primero las resumibles por IA; directos/vídeos al final. La usa
    el generador en cada guardado para que la cola no quede con los
    pendientes de antes de generar resúmenes.
    """
    pendientes = [n for n in noticias if not n.get("resumen_propio")]
    cola = [
        {
            "titulo": noticia.get("titulo", ""),
            "medio": noticia.get("medio", ""),
            "enlace": noticia.get("enlace", ""),
            "fecha": noticia.get("fecha"),
            "competicion": noticia.get("competicion", ""),
            "deporte": noticia.get("deporte", ""),
            "estado": "pendiente_de_redaccion",
            "resumible_auto": not motivo_no_resumible(noticia),
            "motivo_no_resumible": motivo_no_resumible(noticia) or None,
        }
        for noticia in sorted(
            pendientes,
            key=lambda n: (1 if motivo_no_resumible(n) else 0,
                           0 if es_baloncesto(n) else 1))
    ][:20]
    return {
        "ultima_actualizacion": datetime.now(timezone.utc).isoformat(),
        "total_pendientes": len(pendientes),
        "en_cola": len(cola),
        "instrucciones": "Redactar 2-3 frases originales tras contrastar la publicación enlazada. No copiar el RSS ni inventar datos.",
        "noticias": cola,
    }


def candidatas_imagen(noticias, fallos_imagen, ahora):
    """Noticias sin foto a las que buscar og:image, en orden útil.

    Incluye directos/vídeos y ya resumidas (nunca se visitaban);
    excluye enlaces indirectos (Google/YouTube: su og:image sería la
    del agregador, no la de la noticia) y las que fallaron hace poco.
    Primero el baloncesto sin foto (NBA/ACB salían 0/6 con imagen)
    y, dentro de cada grupo, las que ya tienen resumen propio: su
    tarjeta se ve coja.
    """
    candidatas = []
    for noticia in noticias:
        if noticia.get("imagen"):
            continue
        enlace = (noticia.get("enlace") or "").lower()
        if not enlace or "news.google." in enlace \
                or "youtube." in enlace or "youtu.be" in enlace:
            continue
        fallo = fallos_imagen.get(noticia["enlace"]) or {}
        if int(fallo.get("via", 1)) < VIA_LECTURA:
            fallo = {}  # fallo anterior a la via AMP: no bloquea la foto
        try:
            ultimo = datetime.fromisoformat(
                str(fallo.get("ultimo", "")).replace("Z", "+00:00"))
            # SPORT/DAZN responden 403 también a la AMP: reintentar
            # su foto cada 6 h solo martillea al medio; 24 h basta
            # para detectar si deja de bloquear.
            espera = ESPERA_IMAGEN_HORAS
            host = urlparse(enlace).netloc
            if host.endswith("sport.es") or host.endswith("dazn.com"):
                espera = 24
            if (ahora - ultimo).total_seconds() < espera * 3600:
                continue
        except ValueError:
            pass
        candidatas.append(noticia)
    # Primero el baloncesto sin foto y, dentro de cada grupo, las ya
    # resumidas (tarjeta coja) y las mas recientes: con tope de 10
    # por ejecucion, gastar la pasada en una noticia de ayer sin
    # foto no aporta a la portada de hoy.
    # Orden estable en dos pasadas: fecha descendente y luego grupo.
    candidatas.sort(key=lambda n: str(n.get("fecha") or ""), reverse=True)
    candidatas.sort(key=lambda n: (
        0 if es_baloncesto(n) else 1,
        0 if n.get("resumen_propio") else 1))
    return candidatas


def main():
    if not CLOUDFLARE_ACCOUNT_ID or not CLOUDFLARE_API_TOKEN:
        print("Faltan CLOUDFLARE_ACCOUNT_ID o CLOUDFLARE_API_TOKEN. Se mantiene la cola editorial.")
        return

    inicio = time.monotonic()
    with open("noticias.json", "r", encoding="utf-8") as archivo:
        datos = json.load(archivo)
    with open("resumenes_editoriales.json", "r", encoding="utf-8") as archivo:
        registro = json.load(archivo)

    aprobados = {
        item.get("enlace"): item.get("resumen_propio")
        for item in registro.get("resumenes", [])
        if isinstance(item, dict) and item.get("enlace") and item.get("resumen_propio")
    }
    noticias = datos.get("noticias", [])
    # Purga de previas caducadas ya guardadas: sin esto el resumen
    # de antes del partido se reutilizaba por URL para siempre
    # bajo el titular con el resultado. Al caer, la noticia vuelve
    # a pendiente y se regenera en esta misma pasada.
    # También caen los resúmenes de 1x1/uno por uno ya
    # guardados: inventaban hechos (ver motivo_no_resumible)
    # y se reutilizaban por URL en cada pasada.
    enlaces_caducados = {
        n.get("enlace") for n in noticias
        if resumen_es_previa_caducada(
            n.get("titulo"), n.get("resumen_propio")
            or aprobados.get(n.get("enlace")))
        or (("1x1" in (n.get("titulo") or "").lower()
             or "uno por uno" in (n.get("titulo") or "").lower())
            and (n.get("resumen_propio")
                 or aprobados.get(n.get("enlace"))))}
    if enlaces_caducados:
        registro["resumenes"] = [
            item for item in registro.get("resumenes", [])
            if not (isinstance(item, dict)
                    and item.get("enlace") in enlaces_caducados)]
        for enlace in enlaces_caducados:
            aprobados.pop(enlace, None)
        print(f"Resúmenes de previa caducados purgados: "
              f"{len(enlaces_caducados)}")
    for noticia in noticias:
        if noticia.get("enlace") in enlaces_caducados:
            noticia.pop("resumen_propio", None)
        if not noticia.get("resumen_propio") and noticia.get("enlace") in aprobados:
            noticia["resumen_propio"] = aprobados[noticia["enlace"]]

    descripciones_rss = cargar_descripciones_rss()
    progreso = registro.setdefault("progreso_revision", {})
    fallos = progreso.setdefault("fallos", {})
    ahora = datetime.now(timezone.utc)

    def en_espera(url):
        fallo = fallos.get(url) or {}
        if fallo.get("motivo") in MOTIVOS_LECTURA \
                and int(fallo.get("via", 1)) < VIA_LECTURA:
            return False
        try:
            ultimo = datetime.fromisoformat(str(fallo.get("ultimo", "")).replace("Z", "+00:00"))
        except ValueError:
            return False
        espera = ESPERA_HORAS.get(fallo.get("motivo", "error"), 3)
        if int(fallo.get("intentos", 0)) >= 3:
            espera *= 2
        return (ahora - ultimo).total_seconds() < espera * 3600

    def registrar_fallo(url, motivo, detalle=""):
        anterior = fallos.get(url) or {}
        fallo = {
            "intentos": int(anterior.get("intentos", 0)) + 1,
            "ultimo": datetime.now(timezone.utc).isoformat(),
            "motivo": motivo,
            "via": VIA_LECTURA,
        }
        # Detalle diagnóstico (p. ej. código HTTP): sin él no se puede
        # distinguir un 403 de bloqueo a bots de un 404/5xx transitorio.
        if detalle:
            fallo["detalle"] = str(detalle)[:120]
        fallos[url] = fallo

    pendientes_por_enlace = {}
    for noticia in noticias:
        if noticia.get("resumen_propio") or motivo_no_resumible(noticia):
            continue
        if noticia["enlace"] not in pendientes_por_enlace:
            pendientes_por_enlace[noticia["enlace"]] = noticia
    # La cuota IA manda primero a baloncesto y luego a fútbol: antes
    # empataban y un resumen de cricket o hípica (BBC Deportes)
    # podía gastar el hueco de una noticia de LaLiga pendiente el
    # mismo día, y las NBA/ACB esperaban detrás de todo el fútbol.
    pendientes = sorted(
        pendientes_por_enlace.values(),
        key=lambda n: (1 if en_espera(n["enlace"]) else 0,
                       prioridad_resumen(n)),
    )

    generados = 0
    revisados = 0
    descartes = Counter()
    # Total en espera al empezar, no solo los que el escaneo alcanza
    # a ver antes de completar la cuota (antes variaba con el orden).
    en_espera_omitidos = sum(
        1 for n in pendientes if en_espera(n["enlace"]))
    aplazados_segunda_pasada = 0
    segunda_pasada = {"revisados": 0, "generados": 0}
    reintentos_espera = {"revisados": 0, "generados": 0}
    imagenes_nuevas = 0
    imagenes_revisadas = 0
    cuota_agotada = False
    originales = {}  # url -> texto, para no releer la fuente en la 2ª pasada

    def guardar():
        registro["resumenes"] = registro.get("resumenes", [])[-1500:]
        progreso["ultima_ejecucion"] = {
            "fecha": datetime.now(timezone.utc).isoformat(),
            "revisados": revisados,
            "generados": generados,
            "descartes": dict(descartes),
            "en_espera_omitidos": en_espera_omitidos,
            "segunda_pasada": dict(segunda_pasada),
            "aplazados_segunda_pasada": aplazados_segunda_pasada,
            "reintentos_espera": dict(reintentos_espera),
            "imagenes_nuevas": imagenes_nuevas,
            "imagenes_revisadas": imagenes_revisadas,
        }
        _guardar_json("resumenes_editoriales.json", registro)
        # Diagnóstico recalculado siempre desde el estado actual, para
        # que total = con_resumen + pendientes_resumibles +
        # no_resumibles en cualquier guardado intermedio o final.
        con_resumen = sum(1 for n in noticias if n.get("resumen_propio"))
        no_resumibles = Counter(
            motivo for n in noticias if not n.get("resumen_propio")
            for motivo in [motivo_no_resumible(n)] if motivo)
        pendientes_resumibles = sum(
            1 for n in noticias
            if not n.get("resumen_propio") and not motivo_no_resumible(n))
        datos["total_con_resumen_propio"] = con_resumen
        datos["pendientes_de_resumen"] = len(noticias) - con_resumen
        datos["pendientes_resumibles_auto"] = pendientes_resumibles
        denominador = con_resumen + pendientes_resumibles
        datos["diagnostico_resumenes"] = {
            "actualizado": datetime.now(timezone.utc).isoformat(),
            "total": len(noticias),
            "con_resumen_propio": con_resumen,
            "pendientes_total": len(noticias) - con_resumen,
            "pendientes_resumibles": pendientes_resumibles,
            "no_resumibles_auto": dict(no_resumibles),
            "no_resumibles_total": sum(no_resumibles.values()),
            "cobertura_sobre_resumibles_pct": (
                round(100 * con_resumen / denominador, 1) if denominador else None),
            "ultima_ejecucion": progreso["ultima_ejecucion"],
            "baloncesto_por_competicion": baloncesto_por_competicion(noticias),
        }
        con_imagen = sum(1 for n in noticias if n.get("imagen"))
        datos["diagnostico_imagenes"] = {
            "actualizado": datetime.now(timezone.utc).isoformat(),
            "total": len(noticias),
            "con_imagen": con_imagen,
            "sin_imagen": len(noticias) - con_imagen,
        }
        _guardar_json("noticias.json", datos)
        # La cola se regenera con el estado actual: si no, conserva
        # como pendientes las que acaban de recibir resumen.
        _guardar_json("cola_editorial.json",
                      construir_cola_editorial(noticias))

    EXTRA_POR_MOTIVO = {
        "longitud": "IMPORTANTE: el resumen debe tener entre 150 y 380 caracteres.",
        "copia_literal": "IMPORTANTE: no reproduzcas ninguna frase del texto; reescribe por completo.",
        "previa_caducada": (
            "IMPORTANTE: el titular ya trae el resultado final; "
            "redacta la crónica en pasado con ese marcador, nada "
            "de previa ni de lo que buscará cada equipo."),
        "cifras_sin_respaldo": (
            "IMPORTANTE: no incluyas ninguna cifra, ni en dígitos ni en "
            "palabras, que no aparezca en el titular o en el texto."),
        "sin_cierre": "IMPORTANTE: termina con punto.",
        "sin_respuesta": "IMPORTANTE: devuelve el resumen en 2 o 3 frases completas.",
        "no_publicable": (
            "IMPORTANTE: si el texto contiene hechos concretos suficientes, "
            "resúmelos sin añadir nada; solo responde NO_PUBLICABLE si de "
            "verdad no hay hechos contrastables."),
    }

    def intentar(noticia, extra="", es_segunda=False):
        """Un artículo. Devuelve (estado, motivo) con estado en
        generado/reintentable/descartado/cuota. Solo registra el fallo
        (y su espera) cuando ya no habrá otra pasada en esta ejecución."""
        nonlocal generados, revisados, cuota_agotada, imagenes_nuevas
        url = noticia["enlace"]
        titulo = (noticia.get("titulo") or "").strip()
        medio = (noticia.get("medio") or "").strip()
        revisados += 1
        if es_segunda:
            segunda_pasada["revisados"] += 1
        progreso["ultima_url_revisada"] = url
        fuente_texto = "articulo"
        if url in originales:
            original, fuente_texto = originales[url]
        else:
            try:
                original, detalle, imagen = obtener_texto_original(url)
                # La foto del artículo original rellena la noticia si el
                # RSS no traía ninguna, aunque el texto no dé para resumen.
                imagen = imagen_original_valida(imagen)
                if imagen and not noticia.get("imagen"):
                    for otra in noticias:
                        if otra.get("enlace") == url and not otra.get("imagen"):
                            otra["imagen"] = imagen
                    imagenes_nuevas += 1
            except requests.HTTPError as error:
                codigo = error.response.status_code if error.response is not None else "HTTP"
                respaldo = descripcion_rss_valida(
                    descripciones_rss.get(url), titulo) \
                    if codigo in (401, 403, 429) else ""
                if not respaldo:
                    print(f"Fuente no disponible ({codigo}): {titulo}")
                    registrar_fallo(url, "http_fuente", f"HTTP {codigo}")
                    return "descartado", "http_fuente"
                print(f"Artículo bloqueado ({codigo}); resumen "
                      f"desde la descripción RSS leída: {titulo}")
                original, fuente_texto = respaldo, "rss"
            except requests.RequestException as error:
                print(f"No se pudo leer la fuente {titulo}: {str(error)[:160]}")
                registrar_fallo(url, "error", type(error).__name__)
                return "descartado", "error_fuente"
            if len(original) < MIN_TEXTO_ORIGINAL:
                respaldo = descripcion_rss_valida(
                    descripciones_rss.get(url), titulo)
                if not respaldo:
                    print(f"Sin texto original suficiente: {titulo} ({detalle})")
                    registrar_fallo(url, "sin_texto")
                    return "descartado", "sin_texto"
                print(f"Poco texto en el artículo; resumen desde "
                      f"la descripción RSS leída: {titulo}")
                original, fuente_texto = respaldo, "rss"
            originales[url] = (original, fuente_texto)
        resumen, motivo = "", ""
        try:
            for intento in range(2):
                resumen, motivo_ia = generar_resumen(
                    titulo, medio, url, original, extra if intento == 0 else
                    EXTRA_POR_MOTIVO.get(motivo, ""))
                if resumen:
                    ok, motivo = validar_resumen(resumen, titulo, original)
                    if ok:
                        break
                    resumen = ""
                else:
                    motivo = motivo_ia or "sin_respuesta"
                    if motivo == "no_publicable":
                        break  # a la segunda pasada, no insistir al momento
        except CuotaIA:
            print("Cuota temporal de IA alcanzada; se continuará en la siguiente ejecución.")
            cuota_agotada = True
            return "cuota", "cuota_ia"
        except (requests.RequestException, ValueError, KeyError) as error:
            print(f"IA no disponible para {titulo}: {str(error)[:180]}")
            registrar_fallo(url, "error")
            return "descartado", "error_ia"
        if not resumen:
            if not es_segunda:
                return "reintentable", motivo or "validacion"
            print(f"Resumen descartado en segunda pasada ({motivo}): {titulo}")
            registrar_fallo(url, "no_publicable" if motivo == "no_publicable"
                            else "validacion" if motivo in EXTRA_POR_MOTIVO
                            and motivo != "sin_respuesta" else "error")
            return "descartado", motivo or "validacion"
        registro.setdefault("resumenes", []).append(
            {"enlace": url, "resumen_propio": resumen,
             "fuente_texto": fuente_texto})
        aprobados[url] = resumen
        fallos.pop(url, None)
        for otra in noticias:
            if otra.get("enlace") == url:
                otra["resumen_propio"] = resumen
        generados += 1
        if es_segunda:
            segunda_pasada["generados"] += 1
        print(f"Resumen propio generado: {titulo}")
        guardar()
        time.sleep(0.5)
        return "generado", ""

    def presupuesto_agotado(segunda=False):
        if generados >= MAX_RESUMENES_POR_EJECUCION:
            return True
        # La segunda pasada no consume artículos nuevos: el tope de
        # revisados no debe impedirla, o los reintentables se quedan
        # sin el reintento prometido y con espera de horas.
        if not segunda and revisados >= MAX_ARTICULOS_A_REVISAR:
            return True
        if time.monotonic() - inicio > MAX_SEGUNDOS_EJECUCION:
            print("Presupuesto de tiempo alcanzado; se continúa en la siguiente ejecución.")
            return True
        return False

    reintentables = []
    for noticia in pendientes:
        if cuota_agotada or presupuesto_agotado():
            break
        if en_espera(noticia["enlace"]):
            continue
        estado, motivo = intentar(noticia)
        if estado == "reintentable":
            reintentables.append((noticia, motivo))
        elif estado == "descartado":
            descartes[motivo] += 1

    # Segunda pasada: con la cuota aún sin completar, reintentar los
    # que fallaron validación/no publicable con instrucción guiada,
    # en vez de dejarlos esperando horas por un solo intento malo.
    for noticia, motivo in reintentables:
        if cuota_agotada or presupuesto_agotado(segunda=True):
            # Sin segunda pasada por cuota de IA, tiempo o cuota de
            # resúmenes ya completa: no es fallo del artículo, así
            # que no se le pone espera ni cuenta como descarte; se
            # reintenta en la siguiente ejecución y consta aplazado.
            aplazados_segunda_pasada += 1
            continue
        estado, motivo_final = intentar(
            noticia, EXTRA_POR_MOTIVO.get(motivo, ""), es_segunda=True)
        if estado == "descartado":
            descartes[motivo_final] += 1

    # Fase final: si sobra cuota, reintentar los pendientes en espera
    # en vez de dejar la ejecución a cero (2026-12-19: 17 en espera,
    # 0 revisados). Los más antiguos primero, con suelo entre intentos
    # según el motivo y tope por ejecución.
    def ultimo_fallo(url):
        try:
            return datetime.fromisoformat(
                str((fallos.get(url) or {}).get("ultimo", "")).replace("Z", "+00:00"))
        except ValueError:
            return None

    def puede_reintentar(url):
        fallo = fallos.get(url) or {}
        ultimo = ultimo_fallo(url)
        if ultimo is None:
            return True
        detalle = str(fallo.get("detalle", ""))
        if fallo.get("motivo") in MOTIVOS_LECTURA \
                and int(fallo.get("via", 1)) < VIA_LECTURA:
            return True
        if detalle in ("HTTP 404", "HTTP 410"):
            suelo = 12
        elif detalle == "HTTP 403" or fallo.get("motivo") == "no_publicable":
            suelo = SUELO_REINTENTO_BLOQUEO_HORAS
        else:
            suelo = SUELO_REINTENTO_HORAS
        return (datetime.now(timezone.utc) - ultimo).total_seconds() >= suelo * 3600

    if not cuota_agotada and generados < MAX_RESUMENES_POR_EJECUCION:
        # Baloncesto primero también aquí: con 22 resumibles en
        # espera y tope de 8 reintentos, el orden por antigüedad
        # dejaba las NBA/ACB detrás de todo el fútbol en espera.
        en_espera_reintentables = sorted(
            (n for n in pendientes
             if not n.get("resumen_propio") and en_espera(n["enlace"])
             and puede_reintentar(n["enlace"])),
            key=lambda n: (prioridad_resumen(n),
                           ultimo_fallo(n["enlace"]) or ahora),
        )[:MAX_REINTENTOS_EN_ESPERA]
        for noticia in en_espera_reintentables:
            if cuota_agotada or presupuesto_agotado():
                break
            reintentos_espera["revisados"] += 1
            generados_antes = generados
            estado, motivo = intentar(noticia)
            if estado == "reintentable" and not cuota_agotada \
                    and not presupuesto_agotado(segunda=True):
                estado, motivo = intentar(
                    noticia, EXTRA_POR_MOTIVO.get(motivo, ""), es_segunda=True)
            if estado == "descartado":
                descartes[motivo] += 1
            reintentos_espera["generados"] += generados - generados_antes

    # Pasada de imágenes: directos/vídeos y resumidas sin foto nunca
    # se visitaban en las fases de resumen (37/100 sin imagen el
    # 2026-12-19). Solo og:image del propio medio, con tope, espera
    # tras fallo y dentro del presupuesto de tiempo de la ejecución.
    fallos_imagen = progreso.setdefault("fallos_imagen", {})
    # Sin condicion de cuota IA: buscar la og:image no gasta modelo y
    # antes un 429 de Cloudflare dejaba tambien las fotos sin buscar.
    if True:
        for noticia in candidatas_imagen(
                noticias, fallos_imagen,
                datetime.now(timezone.utc))[:MAX_IMAGENES_POR_EJECUCION]:
            if time.monotonic() - inicio > MAX_SEGUNDOS_EJECUCION:
                break
            url = noticia["enlace"]
            imagenes_revisadas += 1
            try:
                _texto, _detalle, imagen = obtener_texto_original(url)
                imagen = imagen_original_valida(imagen)
            except requests.RequestException:
                imagen = ""
            if imagen:
                for otra in noticias:
                    if otra.get("enlace") == url and not otra.get("imagen"):
                        otra["imagen"] = imagen
                imagenes_nuevas += 1
                fallos_imagen.pop(url, None)
            else:
                anterior = fallos_imagen.get(url) or {}
                fallos_imagen[url] = {
                    "intentos": int(anterior.get("intentos", 0)) + 1,
                    "ultimo": datetime.now(timezone.utc).isoformat(),
                    "via": VIA_LECTURA,
                }
    sin_imagen_vigentes = {n["enlace"] for n in noticias
                           if not n.get("imagen")}
    progreso["fallos_imagen"] = {
        url: fallo for url, fallo in list(
            progreso.get("fallos_imagen", {}).items())[-300:]
        if url in sin_imagen_vigentes
    }

    vigentes = {n["enlace"] for n in noticias if not n.get("resumen_propio")}
    progreso["fallos"] = {
        url: fallo for url, fallo in list(fallos.items())[-300:] if url in vigentes
    }
    guardar()
    print(f"Artículos revisados en esta ejecución: {revisados}")
    print(f"Resúmenes propios nuevos en esta ejecución: {generados}")
    print(f"Descartes: {dict(descartes)}")
    print(f"Pendientes resumibles al comenzar: {len(pendientes)}; "
          f"en espera omitidos: {en_espera_omitidos}; "
          f"segunda pasada: {segunda_pasada}; "
          f"aplazados: {aplazados_segunda_pasada}; "
          f"reintentos en espera: {reintentos_espera}; "
          f"imágenes nuevas: {imagenes_nuevas} "
          f"(revisadas sin foto: {imagenes_revisadas})")
    if cuota_agotada:
        print("Ejecución detenida por cuota de IA (sin gastar más llamadas).")


if __name__ == "__main__":
    main()
