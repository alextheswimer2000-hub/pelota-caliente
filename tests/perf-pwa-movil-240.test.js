// Tanda rendimiento/PWA/movil tras PR #239 (SW v85):
// - contacto, criterios editoriales, salud de fuentes y
//   estadisticas editoriales precacheadas: enlazadas desde pie y
//   portada, sin red y sin visita previa abrian la 404.
// - network-first sirve la copia guardada si la red responde
//   404/5xx (despliegue a medias) en vez de la pagina/JSON de
//   error; los datos lentos tampoco devuelven el cuerpo de error.
// - Enlaces de la 404 con href real: sin JS (o antes de que corra)
//   eran <a> sin destino, invisibles para teclado/lector.
// - Escudos favoritos del chip de identidad a 24px (minimo WCAG
//   AA de objetivo) y puntos con suelo de 11px, sin engordar la
//   cabecera compacta.
// Ejecutar: node tests/perf-pwa-movil-240.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v91: HTML+CSS+JS */
const ok = (cond, msg) => assert.ok(cond, msg);

const sw = read("sw.js");
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 85,
  "SW v85 o posterior");
const shell = sw.slice(sw.indexOf("const APP_SHELL"), sw.indexOf("const CORE_SHELL"));
for (const page of ["contacto.html", "criterios-editoriales.html",
  "salud-fuentes.html", "estadisticas-editoriales.html"]) {
  ok(shell.includes('"./' + page + '"'), page + " precacheada (offline)");
}
for (const game of ["modo-carrera.html", "basket-arena.html", "fantasy.html"]) {
  ok(!shell.includes('"./' + game + '"'), game + " sigue fuera del precache");
}
ok(sw.includes("if (winner && !winner.ok && cached) return cached;"),
  "network-first: error de red no tapa la copia guardada");
ok(sw.includes("return (fresh && fresh.ok) ? fresh : unavailableJson(url.pathname);"),
  "datos lentos: sin copia, forma vacia en vez de cuerpo de error");

const notFound = read("404.html");
for (const href of ["./index.html", "./marcadores.html",
  "./clasificaciones.html", "./juegos.html"]) {
  ok(notFound.includes('href="' + href + '" data-path='),
    "404: enlace con href real a " + href);
}
ok(!/<a(?![^>]*href=)[^>]*data-path=/.test(notFound),
  "404: ningun enlace sin href");

const cuenta = read("cuenta.js");
ok(cuenta.includes("min-width:24px;min-height:24px"),
  "escudo favorito: objetivo de 24px");
ok(!cuenta.includes("min-width:21px") && !cuenta.includes("min-width:23px"),
  "escudo favorito: sin objetivos de 21/23px");

const css = read("accesibilidad.css");
ok(css.includes(".pc-id-balance{font-size:11px!important}"),
  "puntos del chip con suelo de 11px");
ok(css.includes(".pc-pwa-instalar,.pc-suscripcion,.pc-compartir,.pc-ad-slot"),
  "impresion sin instalar/suscripcion/compartir/publicidad");

// Lo que esta tanda no debe romper: contador privado y directo 10 s.
const index = (read("index.html")+read("portada.css")+read("portada.js"));
ok(!/visitas hoy/i.test(index), "contador de visitas no visible en portada");
const marcadores = read("marcadores.html");
ok(marcadores.includes("liveSoon?10000:60000"), "directo sigue refrescando cada 10 s");

console.log("perf-pwa-movil-240: ok");
