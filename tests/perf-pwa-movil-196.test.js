/* Tanda rendimiento/PWA/movil tras PR #195 (SW v59):
   - Porra (shortcut del manifest) precacheada: sin red abria la 404.
   - Precache y refrescos SWR con prioridad baja: no compiten con la
     primera pantalla en la primera visita.
   - Barra inferior: el respiro del body suma el safe-area (el pie
     quedaba tapado en iPhone) y el boton de cookies deja de caer
     sobre el boton de menu/chat en movil.
   - Cabeceras secundarias en movil sin partir la marca en dos
     lineas; lanzador del chat a la derecha del menu, sin solape.
   - Boton de menu/drawer con safe-area superior (app apaisada).
   Ejecutar: node tests/perf-pwa-movil-196.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 59,
  "SW v59 o posterior");
assert(sw.includes('"./porra.html",'), "porra precacheada (shortcut offline)");
assert(sw.includes('{ cache: "reload", priority: "low" }'),
  "precache con prioridad baja");
assert((sw.match(/fetch\(request, \{ priority: "low" \}\)/g) || []).length >= 2,
  "refrescos SWR (datos lentos y estaticos) con prioridad baja");

const barra = read("barra-inferior.css");
assert(barra.includes(
  "body{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}"),
  "respiro del body con safe-area: la barra no tapa el pie");
assert(barra.includes("body .pc-cookie-settings-trigger{") &&
  barra.includes("bottom:calc(152px + env(safe-area-inset-bottom,0px))"),
  "cookies por encima de menu/chat en movil, sin taparlos");

const a11y = read("accesibilidad.css");
assert(a11y.includes("header .top:has(> .back) .brand{"),
  "marca secundaria reducida en movil");
assert(a11y.includes("header .top > .back{flex:none;white-space:nowrap"),
  "enlace de vuelta sin partir ni encoger");
assert(a11y.includes("body .live-chat-launcher{") &&
  a11y.includes("left:calc(74px + env(safe-area-inset-left,0px))"),
  "chat a la derecha del boton de menu, sin solape");

const nav = read("navegacion.css");
assert(nav.includes(
  "#pcDrawerBtn{top:max(14px,env(safe-area-inset-top,0px))}"),
  "boton de menu con safe-area superior");
assert(nav.includes("body:has(#pcSiteNav) #pcDrawerBtn{top:auto}"),
  "en movil con barra el boton sigue abajo");
assert(read("navegacion.js").includes('link.fetchPriority = "low"'),
  "prefetch de paginas con prioridad baja");

/* Iconos: la via PNG binaria sigue bloqueada (conector UTF-8); el
   manifest no debe apuntar a los icon-*.png de texto base64. */
const manifest = JSON.parse(read("manifest.json"));
assert(manifest.icons.every((i) => i.src.endsWith(".svg")),
  "manifest solo SVG valido hasta tener PNG binario real");
assert(manifest.shortcuts.some((s) => s.url === "./porra.html"),
  "shortcut porra presente (y ahora precacheado)");

console.log("perf-pwa-movil-196 OK");
