/* Tanda rendimiento/accesibilidad/SEO/PWA tras PR #131 (SW v31):
   poda de cache runtime y clave estatica sin query en el SW v32 sin
   tocar la frescura del directo, prefetch prudente (juegos pesados y
   foco de teclado con espera), observador de medios de una pasada con
   vaciado en pestana oculta, viewport-fit=cover + safe-area en todas
   las paginas, porra con registro de SW, preconnect a jsDelivr en
   portada/marcadores, manifest con iconos en shortcuts y JSON-LD en
   las secciones principales.
   Ejecutar: node tests/perf-a11y-seo-132.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 33,
  "SW v33 o posterior (subido en la tanda 136)");
assert(sw.includes("MAX_CACHE_ENTRIES = 140"), "poda de cache con tope");
assert(sw.includes("PROTECTED_PATHS"), "poda protege app shell y datos");
assert(sw.includes("trimCache"), "SW poda la cache runtime");
assert(sw.includes("only-if-cached"), "SW no responde a only-if-cached ajeno");
assert(sw.includes("const key = isAsset ? cacheKeyFor(url) : request"),
  "estaticos con clave sin query");
/* Frescura del directo intacta: marcadores y proximos siguen fuera de
   cualquier ventana sin red (network-first como en la PR #131). */
const bigBlock = sw.slice(sw.indexOf("BIG_CALENDAR = new Set"),
  sw.indexOf("BIG_CALENDAR_FRESH_MS"));
assert(!bigBlock.includes("datos_marcadores.json"), "marcadores fuera de la ventana");
assert(!bigBlock.includes("datos_proximos.json"), "proximos fuera de la ventana");
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"), "ventana datos lentos intacta");
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"), "ventana calendarios intacta");

const nav = read("navegacion.js");
assert(nav.includes("hoverDelay"), "prefetch con espera segun peso de pagina");
assert(nav.includes('"/modo-carrera.html": 1'), "juegos pesados con hover sostenido");
assert(nav.includes("focusTimer"), "prefetch por foco con espera");
assert(nav.includes("focusout"), "prefetch por foco se cancela al salir");
assert(nav.includes('a[target="_blank"]'), "observador de medios de una pasada");
assert(nav.includes("setTimeout(flush, 1000)"), "cola de medios se vacia en pestana oculta");

const css = read("accesibilidad.css");
for (const m of ["env(safe-area-inset-left", "::placeholder", "accent-color",
  ":target{scroll-margin-top:84px}", "text-wrap:pretty"]) {
  assert(css.includes(m), "accesibilidad.css sin " + m);
}
assert.strictEqual(css.split("{").length, css.split("}").length,
  "llaves CSS desequilibradas");
assert(read("navegacion.css").includes("env(safe-area-inset-left"),
  "drawer respeta el notch");
assert(read("barra-inferior.css").includes("env(safe-area-inset-left"),
  "barra inferior respeta el notch");

const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
assert(pages.length >= 21, "se esperaban al menos 21 paginas");
for (const page of pages) {
  const html = read(page);
  assert(html.includes("viewport-fit=cover"), page + " sin viewport-fit=cover");
  // Portada: portada-extra.css tras accesibilidad.css (v105, bloques
  // tardios que deben ganar); resto: accesibilidad.css ultima.
  const cierre = page === "index.html"
    ? /accesibilidad\.css"><link rel="stylesheet" href="\.\/portada-extra\.css">\s*<\/head>/
    : '<link rel="stylesheet" href="./accesibilidad.css"></head>';
  assert(cierre.test ? cierre.test(html) : html.includes(cierre),
    page + ": accesibilidad.css debe cerrar el head (portada con portada-extra.css detras)");
}
assert(read("porra.html").includes('navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"})'),
  "porra registra el service worker como el resto");
for (const page of ["index.html", "marcadores.html"]) {
  assert(read(page).includes('<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>'),
    page + " sin preconnect a jsDelivr");
}

const manifest = JSON.parse(read("manifest.json"));
assert(manifest.launch_handler, "manifest con launch_handler");
for (const sc of manifest.shortcuts || []) {
  assert(Array.isArray(sc.icons) && sc.icons.length, "shortcut sin icono: " + sc.name);
}
for (const page of ["marcadores.html", "clasificaciones.html", "calendario.html",
  "juegos.html", "porra.html"]) {
  const html = read(page);
  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(block, page + " sin JSON-LD");
  const data = JSON.parse(block[1]);
  const types = (data["@graph"] || []).map((n) => n["@type"]);
  assert(types.includes("WebPage") && types.includes("BreadcrumbList"),
    page + " JSON-LD incompleto");
}

console.log("perf-a11y-seo-132 OK (" + pages.length + " paginas)");
