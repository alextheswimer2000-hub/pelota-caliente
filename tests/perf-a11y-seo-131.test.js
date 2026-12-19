/* Tanda rendimiento/accesibilidad/SEO tras PR #128 (directo 10 s,
   IA streaming, SW v29): navigation preload y ventanas de frescura
   en el SW sin tocar marcadores/proximos, prefetch solo con hover
   sostenido, trampa de foco en el drawer, agente IA sin ping
   incondicional, porra con cabecera SEO/PWA completa y boton de
   cookies de 44px que no tapa la barra inferior ni el agente.
   Ejecutar: node tests/perf-a11y-seo-131.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 32,
  "SW v32 o posterior (v30 es de la PR #129)");
assert(sw.includes("navigationPreload"), "SW con navigation preload");
assert(sw.includes("event.preloadResponse"), "SW reutiliza el preload");
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"),
  "datos lentos sin refresco si la copia tiene <3 min");
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"),
  "calendarios grandes sin red si la copia tiene <30 min");
for (const f of ["datos_deportivos.json", "datos_futbol_espanol.json"]) {
  assert(sw.includes('"' + f + '"'), "SW conoce " + f);
}
/* Frescura del directo intacta: marcadores y proximos no entran en
   ninguna ventana sin red (siguen network-first). */
const bigBlock = sw.slice(sw.indexOf("BIG_CALENDAR = new Set"),
  sw.indexOf("BIG_CALENDAR_FRESH_MS"));
assert(!bigBlock.includes("datos_marcadores.json"), "marcadores fuera de la ventana");
assert(!bigBlock.includes("datos_proximos.json"), "proximos fuera de la ventana");

const nav = read("navegacion.js");
assert(nav.includes('e.key !== "Tab"'), "drawer con trampa de foco Tab");
assert(nav.includes("hoverTimer = setTimeout"), "prefetch con hover sostenido");
assert(nav.includes("pointerout"), "prefetch se cancela al salir del enlace");
assert(nav.includes("loading") && nav.includes("lazy"),
  "medios diferidos siguen en navegacion.js");

const agente = read("agente-ia.js");
assert(!agente.includes("setTimeout(warm"), "sin ping incondicional del agente");
assert(agente.includes('btn.addEventListener("pointerover", warm'),
  "agente precalienta con intencion");
assert(agente.includes('aria-controls", "pc-ia-panel"'),
  "boton del agente enlazado a su panel");
const agenteCss = read("agente-ia.css");
assert(agenteCss.includes(".pc-ia-chip{min-height:44px"),
  "chips del agente de 44px");
assert(agenteCss.includes("env(safe-area-inset-bottom)"),
  "agente respeta el safe-area");

const porra = read("porra.html");
const head = porra.slice(0, porra.indexOf("</head>"));
for (const m of [
  'rel="canonical" href="https://alextheswimer2000-hub.github.io/pelota-caliente/porra.html"',
  'name="robots" content="index,follow',
  'property="og:title"', 'property="og:description"',
  'property="og:url"', 'name="twitter:card"',
  'name="theme-color"', 'rel="manifest"',
  'rel="apple-touch-icon"',
]) {
  assert(head.includes(m), "porra sin " + m);
}
assert(!head.includes("pelota-caliente-logo.svg"),
  "og:image de porra ya no es SVG (las redes no lo pintan)");
assert(head.includes("icon.svg"), "og:image de porra en SVG valido como el resto (PNG aun texto base64)");

const cookies = read("cookie-consent.js");
assert(cookies.includes(".pc-cookie-settings-trigger{position:fixed;z-index:99998;left:12px;"),
  "boton de cookies a la izquierda, sin tapar el agente");
assert(cookies.includes("min-height:44px"), "boton de cookies de 44px");
assert(cookies.includes("env(safe-area-inset-bottom)"),
  "boton de cookies respeta el safe-area");
assert(!cookies.includes('"aria-modal":"true"});\n    banner.append'),
  "banner de cookies sin aria-modal falso");
assert(cookies.includes('event.key!=="Escape"'),
  "panel de cookies cierra con Escape");

console.log("perf-a11y-seo-131 OK");
