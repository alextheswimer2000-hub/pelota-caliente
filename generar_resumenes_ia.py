import json
import os
import re
import time
from html.parser import HTMLParser
from urllib.parse import urlparse

import requests


CLOUDFLARE_ACCOUNT_ID = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
CLOUDFLARE_API_TOKEN = os.getenv("CLOUDFLARE_API_TOKEN", "").strip()
MODELO = os.getenv("CLOUDFLARE_AI_MODEL", "@cf/zai-org/glm-4.7-flash").strip()
# El workflow fija valores conservadores; el suelo diario garantiza cobertura
# sin editar el workflow (sin permiso de la integración).
MAX_RESUMENES_POR_EJECUCION = max(10, int(os.getenv("MAX_RESUMENES_IA", "6")))
MAX_ARTICULOS_A_REVISAR = max(16, int(os.getenv("MAX_ARTICULOS_IA", "8")))
TIMEOUT = (6, 12)


class ExtractorArticulo(HTMLParser):
    """Extrae texto editorial de párrafos y metadatos de la página original."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parrafos = []
        self.actual = []
        self.en_parrafo = False
        self.meta = []
        self.en_title = False
        self.title_parts = []
        self.en_jsonld = False
        self.jsonld_actual = []
        self.jsonld = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            nombre = (attrs.get("property") or attrs.get("name") or "").lower()
            contenido = attrs.get("content", "").strip()
            if nombre in ("og:description", "description", "twitter:description") and contenido:
                self.meta.append(contenido)
        if tag == "title":
            self.en_title = True
        if tag == "script" and "ld+json" in attrs.get("type", "").lower():
            self.en_jsonld = True
            self.jsonld_actual = []
        if tag == "p":
            self.en_parrafo = True
            self.actual = []

    def handle_data(self, data):
        limpio = re.sub(r"\s+", " ", data).strip()
        if not limpio:
            return
        if self.en_jsonld:
            self.jsonld_actual.append(data)
        if self.en_parrafo:
            self.actual.append(limpio)
        if self.en_title:
            self.title_parts.append(limpio)

    def handle_endtag(self, tag):
        if tag == "script" and self.en_jsonld:
            self.jsonld.append("".join(self.jsonld_actual))
            self.jsonld_actual = []
            self.en_jsonld = False
        if tag == "p" and self.en_parrafo:
            texto = re.sub(r"\s+", " ", " ".join(self.actual)).strip()
            if len(texto) >= 45:
                self.parrafos.append(texto)
            self.actual = []
            self.en_parrafo = False
        elif tag == "title":
            self.en_title = False


def obtener_texto_original(url):
    host = (urlparse(url).hostname or "").lower()
    if not host or host.endswith("google.com") or host.endswith("news.google.com"):
        return "", "El enlace no apunta directamente al medio original."

    respuesta = requests.get(
        url,
        timeout=TIMEOUT,
        allow_redirects=True,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; PelotaCalienteBot/1.0; +https://alextheswimer2000-hub.github.io/pelota-caliente/)",
            "Accept": "text/html,application/xhtml+xml"
        }
    )
    respuesta.raise_for_status()
    if "html" not in respuesta.headers.get("content-type", "").lower():
        return "", "La publicación no ofrece una página HTML legible."

    parser = ExtractorArticulo()
    parser.feed(respuesta.text[:2_000_000])
    parrafos = []
    vistos = set()
    for parrafo in parser.parrafos:
        clave = parrafo.lower()
        if clave not in vistos:
            vistos.add(clave)
            parrafos.append(parrafo)
    texto = "\n".join(parrafos)

    # Algunos medios incluyen el cuerpo del artículo en datos estructurados JSON-LD.
    textos_jsonld = []
    def recoger_campos_articulo(objeto):
        if isinstance(objeto, dict):
            for clave, valor in objeto.items():
                if clave.lower() in ("articlebody", "description") and isinstance(valor, str):
                    limpio = re.sub(r"<[^>]+>", " ", valor)
                    limpio = re.sub(r"\\s+", " ", limpio).strip()
                    if len(limpio) >= 180:
                        textos_jsonld.append(limpio)
                elif isinstance(valor, (dict, list)):
                    recoger_campos_articulo(valor)
        elif isinstance(objeto, list):
            for elemento in objeto:
                recoger_campos_articulo(elemento)

    for bloque in parser.jsonld:
        try:
            recoger_campos_articulo(json.loads(bloque))
        except (json.JSONDecodeError, TypeError):
            continue

    if len(texto) < 450 and textos_jsonld:
        texto = max(textos_jsonld, key=len) + "\n" + texto
    if len(texto) < 450:
        # La descripción meta solo se acepta como contenido de la página original,
        # nunca se utiliza el texto descriptivo del RSS.
        descripcion = max(parser.meta, key=len, default="")
        if len(descripcion) >= 180:
            texto = descripcion + "\n" + texto
    return texto[:12000], respuesta.url


def generar_resumen(titulo, medio, url, texto_original):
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

Titular: {titulo}
Medio: {medio}
URL original: {url}

Texto extraído de la publicación original:
{texto_original}
"""
    payload = {
        "messages": [
            {"role": "system", "content": "Eres un redactor deportivo riguroso. No inventes hechos."},
            {"role": "user", "content": prompt}
        ],
        # Desactivar el razonamiento interno: para resúmenes breves estaba
        # consumiendo el límite de salida antes de devolver el texto editorial.
        "chat_template_kwargs": {"enable_thinking": False},
        "max_completion_tokens": 500,
        "temperature": 0.2
    }
    respuesta = requests.post(
        endpoint,
        headers={"Authorization": "Bearer " + CLOUDFLARE_API_TOKEN},
        json=payload,
        timeout=(8, 25)
    )
    respuesta.raise_for_status()
    datos = respuesta.json()
    if not datos.get("success", False):
        raise ValueError(str(datos.get("errors", "Cloudflare AI no ha confirmado la generación"))[:300])
    resultado = datos.get("result", {})
    # Workers AI puede devolver response (nativo) o choices/message (Chat Completions).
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
    texto = str(contenido or "").strip()
    if not texto:
        campos = ", ".join(resultado.keys()) if isinstance(resultado, dict) else type(resultado).__name__
        elecciones = (resultado.get("choices") or []) if isinstance(resultado, dict) else []
        detalle = ""
        if elecciones and isinstance(elecciones[0], dict):
            primera = elecciones[0]
            mensaje = primera.get("message") or {}
            delta = primera.get("delta") or {}
            detalle = (
                f"; choice_keys={','.join(primera.keys())}; "
                f"message_keys={','.join(mensaje.keys()) if isinstance(mensaje, dict) else 'n/a'}; "
                f"delta_keys={','.join(delta.keys()) if isinstance(delta, dict) else 'n/a'}; "
                f"finish_reason={primera.get('finish_reason', 'n/a')}"
            )
        print(f"Cloudflare respondió sin texto. Campos recibidos: {campos}{detalle}")
        return ""
    texto = re.sub(r"\s+", " ", texto).strip()
    if texto.upper() == "NO_PUBLICABLE":
        print("IA descartó el artículo: no encontró base suficiente para un resumen seguro.")
        return ""
    if not 80 <= len(texto) <= 450:
        print(f"Respuesta IA descartada por longitud: {len(texto)} caracteres.")
        return ""
    if not re.search(r"[.!?]", texto):
        print("Respuesta IA descartada: no contiene cierre de frase.")
        return ""
    return texto


def main():
    if not CLOUDFLARE_ACCOUNT_ID or not CLOUDFLARE_API_TOKEN:
        print("Faltan CLOUDFLARE_ACCOUNT_ID o CLOUDFLARE_API_TOKEN. Se mantiene la cola editorial.")
        return

    with open("noticias.json", "r", encoding="utf-8") as archivo:
        datos = json.load(archivo)
    with open("resumenes_editoriales.json", "r", encoding="utf-8") as archivo:
        registro = json.load(archivo)

    aprobados = {
        item.get("enlace"): item.get("resumen_propio")
        for item in registro.get("resumenes", [])
        if isinstance(item, dict) and item.get("enlace") and item.get("resumen_propio")
    }

    def resumible(noticia):
        enlace = (noticia.get("enlace") or "").lower()
        titulo = (noticia.get("titulo") or "").lower()
        if not enlace or "news.google." in enlace:
            return False
        if "/videos/" in enlace or "/video/" in enlace or "youtube." in enlace:
            return False
        if "en directo" in titulo or "live" in titulo.split()[-2:]:
            return False
        return True

    # Las más recientes primero: son las visibles en portada. Los enlaces
    # indirectos/vídeo/directos no consumen hueco del lote diario.
    pendientes = [
        noticia for noticia in datos.get("noticias", [])
        if resumible(noticia) and not noticia.get("resumen_propio")
        and noticia.get("enlace") not in aprobados
    ]

    generados = 0
    revisados = 0
    progreso = registro.setdefault("progreso_revision", {})
    ultima_url = progreso.get("ultima_url_revisada", "")
    # Rotamos la cola entre ejecuciones para no atascar siempre los mismos
    # ocho artículos cuando un medio bloquea la lectura automática.
    inicio = 0
    if ultima_url:
        for indice, item in enumerate(pendientes):
            if item.get("enlace") == ultima_url:
                inicio = (indice + 1) % len(pendientes)
                break
    ordenados = pendientes[inicio:] + pendientes[:inicio]
    lote = ordenados[:MAX_ARTICULOS_A_REVISAR]
    for noticia in lote:
        if generados >= MAX_RESUMENES_POR_EJECUCION:
            break
        revisados += 1
        titulo = noticia.get("titulo", "").strip()
        medio = noticia.get("medio", "").strip()
        url = noticia.get("enlace", "").strip()
        progreso["ultima_url_revisada"] = url
        try:
            original, detalle = obtener_texto_original(url)
            if len(original) < 450:
                print(f"Sin texto original suficiente: {titulo} ({detalle})")
                continue
            resumen = generar_resumen(titulo, medio, url, original)
            if not resumen:
                print(f"No publicable tras validación: {titulo}")
                continue
            registro.setdefault("resumenes", []).append({
                "enlace": url,
                "resumen_propio": resumen
            })
            # Publicar el resumen también en la noticia visible de la web.
            # El registro editorial se conserva como fuente de respaldo.
            noticia["resumen_propio"] = resumen
            aprobados[url] = resumen
            generados += 1
            print(f"Resumen propio generado: {titulo}")
            time.sleep(2)
        except requests.HTTPError as error:
            codigo = error.response.status_code if error.response is not None else "HTTP"
            print(f"Fuente o IA no disponible ({codigo}): {titulo}")
            if codigo == 429:
                print("Cuota temporal de IA alcanzada; se continuará en la siguiente ejecución.")
                break
        except (requests.RequestException, ValueError, KeyError) as error:
            print(f"No se pudo resumir {titulo}: {str(error)[:180]}")

    if generados or revisados:
        with open("resumenes_editoriales.json", "w", encoding="utf-8") as archivo:
            json.dump(registro, archivo, ensure_ascii=False, indent=2)
            archivo.write("\n")

    # Recalcular siempre los contadores: el recolector puede haber preservado
    # resúmenes existentes aunque esta ejecución no haya generado ninguno.
    noticias_actuales = datos.get("noticias", [])
    datos["total_con_resumen_propio"] = sum(
        1 for item in noticias_actuales if item.get("resumen_propio")
    )
    datos["pendientes_de_resumen"] = sum(
        1 for item in noticias_actuales
        if item.get("enlace") and not item.get("resumen_propio")
    )
    with open("noticias.json", "w", encoding="utf-8") as archivo:
        json.dump(datos, archivo, ensure_ascii=False, indent=2)
        archivo.write("\n")
    print(f"Artículos revisados en esta ejecución: {revisados}/{len(pendientes)} pendientes")
    print(f"Resúmenes propios nuevos en esta ejecución: {generados}")
    print(f"Pendientes detectados al comenzar: {len(pendientes)}")


if __name__ == "__main__":
    main()
