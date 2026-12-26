/* Tanda tras PR #135: contenido/datos, PWA/iconos y portada.
   - Un fallo de lectura anterior a la via AMP (PR #132) ya no impone
     espera: SPORT/AS seguian 15/15 sin resumen ni foto porque el 403
     de la pagina normal los dejaba en espera y la AMP ni se probaba.
   - La pasada de imagenes no depende de la cuota IA y prioriza las
     noticias resumidas mas recientes.
   - icon-192/512.png siguen siendo texto base64 (no PNG binario) y el
     conector solo escribe UTF-8: manifest, apple-touch-icon y
     og/twitter apuntan al icon.svg valido hasta el arreglo manual
     documentado en README/docs. Ninguna pagina referencia el PNG roto.
   - Fotos de noticia en portada sin referer (hotlink) y sin icono
     roto si el CDN del medio falla.
   - SW v33 precachea tambien marcadores.html.
   Ejecutar: node tests/contenido-pwa-136.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const gen = read("generar_resumenes_ia.py");
assert(Number((gen.match(/VIA_LECTURA = (\d+)/) || [])[1]) >= 2, "version de via de lectura");
assert(gen.includes('MOTIVOS_LECTURA = ("http_fuente", "sin_texto", "error")'),
  "motivos de lectura exentos de espera heredada");
assert(gen.includes('"via": VIA_LECTURA'), "fallos sellados con la via");
assert(!gen.includes("if not cuota_agotada:\n        for noticia in candidatas_imagen"),
  "pasada de imagenes sin condicion de cuota IA");
assert(gen.includes('candidatas.sort(key=lambda n: str(n.get("fecha") or ""), reverse=True)'),
  "candidatas a foto por fecha descendente");

const manifest = JSON.parse(read("manifest.json"));
assert(manifest.icons.length >= 2, "manifest con iconos");
assert(manifest.icons.every((i) => !i.src.endsWith(".png")),
  "manifest sin PNG roto (texto base64, no binario)");
assert(manifest.icons.some((i) => (i.purpose || "").includes("maskable")),
  "manifest con icono maskable");

const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
assert(pages.length >= 22, "al menos 22 paginas");
for (const page of pages) {
  const html = read(page);
  assert(!html.includes("icon-192.png") && !html.includes("icon-512.png"),
    page + " no referencia el PNG roto");
  assert(html.includes('<link rel="apple-touch-icon" href="./icon.svg">'),
    page + " apple-touch-icon valido");
  assert(html.includes("pelotacaliente.es/icon.svg\""),
    page + " og/twitter image valida");
}

const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert((index.match(/referrerPolicy="no-referrer"/g) || []).length >= 2,
  "fotos de portada sin referer (tarjeta, destacada y escudos)");
assert.strictEqual((index.match(/onerror=\(\)=>image\.remove\(\)/g) || []).length, 2,
  "foto rota se retira, sin icono roto");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 33, "SW v33 o posterior");
assert(sw.includes('"./marcadores.html"'), "marcadores precacheado");
/* Frescura del directo intacta tras la tanda. */
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"), "ventana datos lentos");
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"), "ventana calendarios");

console.log("contenido-pwa-136: ok");
