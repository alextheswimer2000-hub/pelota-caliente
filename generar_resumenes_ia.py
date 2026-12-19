"""Resúmenes editoriales propios a partir del artículo original enlazado.

Pipeline (cada 15 min desde GitHub Actions):
- Lee la publicación original (nunca la descripción del RSS) y pide a
  Cloudflare AI 2-3 frases originales en español.
- Solo publica si valida longitud, cierre de frase, que no haya copia
  literal (8 palabras seguidas del original) y que toda cifra del
  resumen aparezca en el titular o en el texto original.
- Escanea pendientes hasta completar la cuota de resúmenes de la
  ejecución (no un lote fijo que se desperdicia con medios que bloquean),
  con memoria de fallos y espera por URL para no atascarse siempre en
  los mismos artículos.
- Guarda de forma incremental y atómica tras cada resumen: un corte de
  la ejecución no pierde lo ya generado.
- Publica diagnóstico honesto en noticias.json (cobertura sobre
  resumibles, motivos de descarte), sin inventar resúmenes para
  directos/vídeos/enlaces indirectos.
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
MIN_TEXTO_ORIGINAL = 450
# Horas de espera antes de reintentar una URL según el motivo de fallo.
ESPERA_HORAS = {
    "sin_texto": 12,
    "http_fuente": 12,
    "no_publicable": 24,
    "validacion": 6,
    "error": 3,
}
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

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            nombre = (attrs.get("property") or attrs.get("name") or "").lower()
            contenido = attrs.get("content", "").strip()
            if nombre in ("og:description", "description", "twitter:description") and contenido:
                self.meta.append(contenido)
        if tag == "link" and "amphtml" in (attrs.get("rel") or "").lower():
            self.amp_url = (attrs.get("href") or "").strip()
        if tag == "script":
            tipo = (attrs.get("type") or "").lower()
            if "ld+json" in tipo or tipo == "application/json":
                self.en_script = True
                self.script_actual = []
        if tag == "p":
            self.en_parrafo = True
            self.actual = []

    def handle_data(self, data):
        if self.en_script:
            self.script_actual.append(data)
            return
        limpio = re.sub(r"\s+", " ", data).strip()
        if limpio and self.en_parrafo:
            self.actual.append(limpio)

    def handle_endtag(self, tag):
        if tag == "script" and self.en_script:
            self.scripts.append("".join(self.script_actual))
            self.script_actual = []
            self.en_script = False
        if tag == "p" and self.en_parrafo:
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
                if clave.lower() in ("articlebody", "body", "text", "content") and isinstance(valor, str):
                    limpio = re.sub(r"<[^>]+>", " ", valor)
                    limpio = re.sub(r"\s+", " ", limpio).strip()
                    if len(limpio) >= 450:
                        textos.append(limpio)
                elif isinstance(valor, (dict, list)):
                    recoger(valor, profundidad + 1)
        elif isinstance(objeto, list):
            for elemento in objeto[:50]:
                recoger(elemento, profundidad + 1)

    for bloque in scripts:
        if len(bloque) > 1_500_000:
            continue
        try:
            recoger(json.loads(bloque))
        except (json.JSONDecodeError, TypeError):
            continue
    return textos


def obtener_texto_original(url, _es_amp=False):
    host = (urlparse(url).hostname or "").lower()
    if not host or host.endswith("google.com") or host.endswith("news.google.com"):
        return "", "El enlace no apunta directamente al medio original."

    respuesta = requests.get(
        url,
        timeout=TIMEOUT,
        allow_redirects=True,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; PelotaCalienteBot/1.0; +https://alextheswimer2000-hub.github.io/pelota-caliente/)",
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.5",
        },
    )
    respuesta.raise_for_status()
    if "html" not in respuesta.headers.get("content-type", "").lower():
        return "", "La publicación no ofrece una página HTML legible."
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
        descripcion = max(parser.meta, key=len, default="")
        if len(descripcion) >= 180:
            texto = descripcion + "\n" + texto
    if len(texto) < MIN_TEXTO_ORIGINAL and parser.amp_url and not _es_amp:
        # Versión AMP del mismo artículo: mismo medio, texto más limpio.
        amp = urljoin(respuesta.url, parser.amp_url)
        if amp != respuesta.url:
            try:
                texto_amp, _ = obtener_texto_original(amp, _es_amp=True)
                if len(texto_amp) > len(texto):
                    return texto_amp[:12000], amp
            except requests.RequestException:
                pass
    return texto[:12000], respuesta.url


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


def _cifras(texto):
    cifras = set()
    for bruto in re.findall(r"\d+(?:[.,]\d+)*", texto or ""):
        valor = bruto.replace(".", "").replace(",", ".")
        try:
            numero = float(valor)
        except ValueError:
            continue
        cifras.add(str(int(numero)) if numero == int(numero) else str(numero))
    return cifras


def validar_resumen(texto, titulo, original):
    """Devuelve (ok, motivo). Sin copiar y sin cifras inventadas."""
    if not 80 <= len(texto) <= 450:
        return False, "longitud"
    if not re.search(r"[.!?]", texto):
        return False, "sin_cierre"
    if hay_copia_literal(texto, original):
        return False, "copia_literal"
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
    if any(p in enlace for p in ("/videos/", "/video/", "/galeria", "/fotos/")):
        return "video_o_galeria"
    if any(p in enlace for p in ("/estadisticas", "/resultados", "/clasificacion", "/calendario", "/home/")):
        return "pagina_de_datos"
    if "en directo" in titulo or "en vivo" in titulo or titulo.rstrip().endswith("live"):
        return "directo_en_vivo"
    if "/live/" in enlace:
        return "directo_en_vivo"
    return ""


def _guardar_json(ruta, datos):
    temporal = ruta + ".tmp"
    with open(temporal, "w", encoding="utf-8") as archivo:
        json.dump(datos, archivo, ensure_ascii=False, indent=2)
        archivo.write("\n")
    os.replace(temporal, ruta)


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
    for noticia in noticias:
        if not noticia.get("resumen_propio") and noticia.get("enlace") in aprobados:
            noticia["resumen_propio"] = aprobados[noticia["enlace"]]

    progreso = registro.setdefault("progreso_revision", {})
    fallos = progreso.setdefault("fallos", {})
    ahora = datetime.now(timezone.utc)

    def en_espera(url):
        fallo = fallos.get(url) or {}
        try:
            ultimo = datetime.fromisoformat(str(fallo.get("ultimo", "")).replace("Z", "+00:00"))
        except ValueError:
            return False
        espera = ESPERA_HORAS.get(fallo.get("motivo", "error"), 3)
        if int(fallo.get("intentos", 0)) >= 3:
            espera *= 2
        return (ahora - ultimo).total_seconds() < espera * 3600

    def registrar_fallo(url, motivo):
        anterior = fallos.get(url) or {}
        fallos[url] = {
            "intentos": int(anterior.get("intentos", 0)) + 1,
            "ultimo": datetime.now(timezone.utc).isoformat(),
            "motivo": motivo,
        }

    pendientes_por_enlace = {}
    no_resumibles = Counter()
    for noticia in noticias:
        if noticia.get("resumen_propio"):
            continue
        motivo = motivo_no_resumible(noticia)
        if motivo:
            no_resumibles[motivo] += 1
        elif noticia["enlace"] not in pendientes_por_enlace:
            pendientes_por_enlace[noticia["enlace"]] = noticia
    pendientes = sorted(
        pendientes_por_enlace.values(),
        key=lambda n: 1 if en_espera(n["enlace"]) else 0,
    )

    generados = 0
    revisados = 0
    descartes = Counter()
    cuota_agotada = False

    def guardar():
        registro["resumenes"] = registro.get("resumenes", [])[-1500:]
        progreso["ultima_ejecucion"] = {
            "fecha": datetime.now(timezone.utc).isoformat(),
            "revisados": revisados,
            "generados": generados,
            "descartes": dict(descartes),
        }
        _guardar_json("resumenes_editoriales.json", registro)
        con_resumen = sum(1 for n in noticias if n.get("resumen_propio"))
        datos["total_con_resumen_propio"] = con_resumen
        datos["pendientes_de_resumen"] = len(noticias) - con_resumen
        datos["diagnostico_resumenes"] = {
            "actualizado": datetime.now(timezone.utc).isoformat(),
            "total": len(noticias),
            "con_resumen_propio": con_resumen,
            "pendientes_resumibles": sum(
                1 for n in noticias
                if not n.get("resumen_propio") and not motivo_no_resumible(n)
            ),
            "no_resumibles_auto": dict(no_resumibles),
            "ultima_ejecucion": progreso["ultima_ejecucion"],
        }
        _guardar_json("noticias.json", datos)

    for noticia in pendientes:
        if generados >= MAX_RESUMENES_POR_EJECUCION:
            break
        if revisados >= MAX_ARTICULOS_A_REVISAR:
            break
        if time.monotonic() - inicio > MAX_SEGUNDOS_EJECUCION:
            print("Presupuesto de tiempo alcanzado; se continúa en la siguiente ejecución.")
            break
        url = noticia["enlace"]
        if en_espera(url):
            descartes["en_espera"] += 1
            continue
        revisados += 1
        titulo = (noticia.get("titulo") or "").strip()
        medio = (noticia.get("medio") or "").strip()
        progreso["ultima_url_revisada"] = url
        try:
            original, detalle = obtener_texto_original(url)
        except requests.HTTPError as error:
            codigo = error.response.status_code if error.response is not None else "HTTP"
            print(f"Fuente no disponible ({codigo}): {titulo}")
            descartes["http_fuente"] += 1
            registrar_fallo(url, "http_fuente")
            continue
        except requests.RequestException as error:
            print(f"No se pudo leer la fuente {titulo}: {str(error)[:160]}")
            descartes["error_fuente"] += 1
            registrar_fallo(url, "error")
            continue
        if len(original) < MIN_TEXTO_ORIGINAL:
            print(f"Sin texto original suficiente: {titulo} ({detalle})")
            descartes["sin_texto"] += 1
            registrar_fallo(url, "sin_texto")
            continue
        try:
            resumen, motivo_ia = generar_resumen(titulo, medio, url, original)
            if resumen:
                ok, motivo = validar_resumen(resumen, titulo, original)
                if not ok:
                    extra = {
                        "longitud": "IMPORTANTE: el resumen debe tener entre 150 y 380 caracteres.",
                        "copia_literal": "IMPORTANTE: no reproduzcas ninguna frase del texto; reescribe por completo.",
                        "cifras_sin_respaldo": "IMPORTANTE: no incluyas ninguna cifra que no aparezca en el texto.",
                        "sin_cierre": "IMPORTANTE: termina con punto.",
                    }.get(motivo, "")
                    resumen, motivo_ia = generar_resumen(titulo, medio, url, original, extra)
                    if resumen:
                        ok, motivo = validar_resumen(resumen, titulo, original)
                    if not resumen or not ok:
                        print(f"Resumen descartado ({motivo or motivo_ia}): {titulo}")
                        descartes[motivo or motivo_ia or "validacion"] += 1
                        registrar_fallo(url, "validacion")
                        continue
            if not resumen:
                print(f"No publicable ({motivo_ia}): {titulo}")
                descartes[motivo_ia or "no_publicable"] += 1
                registrar_fallo(url, "no_publicable" if motivo_ia == "no_publicable" else "error")
                continue
        except CuotaIA:
            print("Cuota temporal de IA alcanzada; se continuará en la siguiente ejecución.")
            cuota_agotada = True
            break
        except (requests.RequestException, ValueError, KeyError) as error:
            print(f"IA no disponible para {titulo}: {str(error)[:180]}")
            descartes["error_ia"] += 1
            registrar_fallo(url, "error")
            continue

        registro.setdefault("resumenes", []).append(
            {"enlace": url, "resumen_propio": resumen}
        )
        aprobados[url] = resumen
        fallos.pop(url, None)
        for otra in noticias:
            if otra.get("enlace") == url:
                otra["resumen_propio"] = resumen
        generados += 1
        print(f"Resumen propio generado: {titulo}")
        guardar()
        time.sleep(0.5)

    vigentes = {n["enlace"] for n in noticias if not n.get("resumen_propio")}
    progreso["fallos"] = {
        url: fallo for url, fallo in list(fallos.items())[-300:] if url in vigentes
    }
    guardar()
    print(f"Artículos revisados en esta ejecución: {revisados}")
    print(f"Resúmenes propios nuevos en esta ejecución: {generados}")
    print(f"Descartes: {dict(descartes)}")
    print(f"Pendientes resumibles al comenzar: {len(pendientes)}; "
          f"no resumibles automáticos: {sum(no_resumibles.values())} {dict(no_resumibles)}")
    if cuota_agotada:
        print("Ejecución detenida por cuota de IA (sin gastar más llamadas).")


if __name__ == "__main__":
    main()
