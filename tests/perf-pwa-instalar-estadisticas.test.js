/* Tanda rendimiento/PWA/movil/accesibilidad/SEO tras PR #188 (SW v56):
   - estadisticas.html (nueva en #186) al estandar de la casa: era la
     unica pagina sin accesibilidad.css, sin manifest, sin OG, sin
     registro del SW (no instalable ni offline desde ahi), sin enlace
     de salto, sin suscripcion-compartir y fuera del sitemap.
   - Instalador PWA visible (pwa-instalar.js): tarjeta en flujo al
     final del main, nunca fija, solo si el navegador declara la app
     instalable o en Safari iOS; cierre recordado 30 dias.
   Ejecutar: node tests/perf-pwa-instalar-estadisticas.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => { const base = fs.readFileSync(name, "utf8"); const extra = ({"estadisticas.html":["estadisticas.css","estadisticas.js"]})[name]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v93: HTML+CSS+JS */

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 56,
  "SW v56 o posterior");
assert(sw.includes('"./pwa-instalar.js"'), "instalador precacheado");
assert(sw.includes('"./estadisticas.html"'), "estadisticas precacheada");

/* estadisticas.html completa como el resto. */
const est = read("estadisticas.html");
const head = est.slice(0, est.indexOf("</head>"));
for (const marca of [
  '<link rel="manifest" href="./manifest.json">',
  '<link rel="apple-touch-icon" href="./icon.svg">',
  'name="mobile-web-app-capable"',
  'property="og:title"',
  'name="twitter:card"',
  'name="robots" content="index,follow',
  '<link rel="canonical" href="https://alextheswimer2000-hub.github.io/pelota-caliente/estadisticas.html">'
]) assert(head.includes(marca), "estadisticas head sin " + marca);
/* accesibilidad.css es la ultima hoja del head. */
const hojas = [...head.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(hojas[hojas.length - 1], "./accesibilidad.css",
  "accesibilidad.css debe ser la ultima hoja: " + hojas.join(","));
assert(est.includes('<a class="pc-skip" href="#contenido">Saltar al contenido</a>'),
  "falta enlace de salto");
assert(est.includes('<main id="contenido" tabindex="-1">'),
  "main destino enfocable del salto");
assert(est.includes('navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"})'),
  "sin registro del SW no hay offline ni instalable desde estadisticas");
assert.strictEqual(
  est.split('<script defer src="./suscripcion-compartir.js"></script>').length - 1, 1,
  "suscripcion-compartir una vez y con defer");
/* Pestanas con estado accesible sincronizado, no solo color. */
assert(est.includes('data-tab="directo" class="active" aria-pressed="true"'));
assert(est.includes('x.setAttribute("aria-pressed",x===b?"true":"false")'));
/* Escudos creados por JS: lazy + decoding async + dimensiones (CLS). */
const bloquesImg = est.match(/const img=el\("img"\);[^}]+/g) || [];
assert.strictEqual(bloquesImg.length, 2, "dos escudos creados por JS");
for (const bloque of bloquesImg) {
  assert(bloque.includes('.loading="lazy"'), "img sin lazy: " + bloque);
  assert(bloque.includes('.decoding="async"'), "img sin decoding async: " + bloque);
  assert(bloque.includes(".width=") && bloque.includes(".height="),
    "img sin dimensiones: " + bloque);
}
assert(read("sitemap.xml").includes(
  "<loc>https://alextheswimer2000-hub.github.io/pelota-caliente/estadisticas.html</loc>"),
  "estadisticas fuera del sitemap");

/* Instalador: en las paginas de contenido, fuera de juegos a
   pantalla completa, legales, 404 y crear-partida. */
const conInstalador = ["index.html", "marcadores.html", "clasificaciones.html",
  "calendario.html", "equipos.html", "equipo.html", "jugador.html",
  "estadisticas.html", "estadisticas-jugadores.html", "juegos.html", "porra.html"];
for (const page of conInstalador) {
  assert.strictEqual(
    read(page).split('<script defer src="./pwa-instalar.js"></script>').length - 1, 1,
    page + " carga pwa-instalar.js una vez y con defer");
}
for (const page of ["fantasy.html", "basket-arena.html", "modo-carrera.html",
  "crear-partida.html", "404.html", "aviso-legal.html"]) {
  assert(!read(page).includes("pwa-instalar.js"),
    page + " no debe llevar instalador (juego/legal/404)");
}
const js = read("pwa-instalar.js");
for (const marca of [
  "beforeinstallprompt",
  "appinstalled",
  "display-mode: standalone",
  "navigator.standalone",
  "Añadir a pantalla de inicio",
  'aria-label", "Cerrar aviso de instalación"',
  "main.appendChild(card)"
]) assert(js.includes(marca), "pwa-instalar.js sin " + marca);
/* Nunca fija: no puede tapar chat, agente IA, cookies ni barra. */
assert(!js.includes("position:fixed") && !js.includes("position: fixed"),
  "la tarjeta de instalacion no debe ser fija");
assert(js.includes("min-height:48px"), "botones tactiles de 48px");

console.log("perf-pwa-instalar-estadisticas: OK");
