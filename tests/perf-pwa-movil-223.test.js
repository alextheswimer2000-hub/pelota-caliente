// Tanda rendimiento/PWA/movil tras PR #222 (SW v76):
// - Chart.js de jugador.html perezoso: sin preload ni script estatico,
//   se descarga al acercarse el grafico o tocar un filtro, y la tabla
//   del historial pinta aunque la libreria tarde o falle (antes
//   drawHistory salia sin pintar tabla ni nota si Chart no habia
//   llegado todavia).
// - Precache de crear-partida.html y estadisticas-jugadores.html:
//   destinos offline de Modo Carrera y de la pestana Estadisticas.
// - Objetivos tactiles de 44px donde la clase de pagina ganaba a la
//   regla generica; cabecera de seccion sin apretar en 320-380px;
//   drawer compacto en apaisado de poca altura.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const ok = (cond, msg) => assert.ok(cond, msg);

const sw = read("sw.js");
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 76,
  "SW v76 o posterior");
ok(sw.includes('"./crear-partida.html",'), "crear-partida precacheada (offline)");
ok(sw.includes('"./estadisticas-jugadores.html",'),
  "estadisticas-jugadores precacheada (offline)");
// Los juegos monoliticos siguen fuera del precache.
const shell = sw.slice(sw.indexOf("const APP_SHELL"), sw.indexOf("const CORE_SHELL"));
for (const game of ["modo-carrera.html", "basket-arena.html", "fantasy.html"]) {
  ok(!shell.includes('"./' + game + '"'), game + " fuera del precache");
}

const jugador = read("jugador.html") + read("jugador.js");
ok(!jugador.includes('rel="preload" as="script" href="https://cdn.jsdelivr.net/npm/chart.js'),
  "sin preload de Chart.js");
ok(!jugador.includes('<script defer src="https://cdn.jsdelivr.net/npm/chart.js'),
  "sin script estatico de Chart.js");
ok(jugador.includes("const ensureChart="), "carga perezosa de Chart.js");
ok(jugador.includes('rootMargin:"400px 0px"'), "grafico al acercarse a pantalla");
ok(jugador.includes("const onFilter="), "filtro tambien pide el grafico");
// La tabla se pinta fuera del bloque que exige Chart.
const draw = jugador.slice(jugador.indexOf("const drawHistory="));
ok(draw.indexOf('const rows=$("historyRows")') >
   draw.indexOf("}else if(chartWanted){"),
  "tabla del historial sin depender de Chart.js");
ok(jugador.includes('role="img" aria-label="Evolución estadística por partido"'),
  "canvas con rol de imagen para lector de pantalla");

const a11y = read("accesibilidad.css");
ok(a11y.includes(".searchbar button,.global-search-filter,.filters button,"),
  "objetivos tactiles 44px en buscador/filtros");
ok(a11y.includes("header .search-nav,"), "acceso a buscador de 44px");
ok(a11y.includes("@media (max-width:380px)"), "cabecera de seccion en pantallas estrechas");
ok(a11y.includes("(orientation:landscape) and (max-height:480px)"),
  "drawer compacto en apaisado de poca altura");

ok(read("404.html").includes('decoding="async"'), "logo del 404 con decoding async");

console.log("perf-pwa-movil-223 ok");
