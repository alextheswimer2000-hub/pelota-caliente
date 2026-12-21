/* Rendimiento/tests tras #296 (SW v108):
   - Proximos partidos de portada (.match-card) con CSS propio en
     portada-extra.css: los escudos ya no heredan .card img (ancho
     completo 16/9 de la foto de noticia), van compactos a 28px como
     en el directo, y la foto de partido reserva su hueco 16/9.
   - Dimensiones en JS (escudo 28x28, foto 960x540) para no saltar
     el layout al cargar las imagenes perezosas.
   - noticias.json sin no-store: reutiliza el preload de la primera
     visita; la frescura la sigue dando el stale-while-revalidate
     del SW (con SW activo, no-store nunca lo saltaba).
   - Directo 10s y contador privado intactos: este frente no los toca.
   Ejecutar: node tests/perf-portada-partidos-css.test.js */
const fs = require("fs"), assert = require("assert");
const read = (f) => fs.readFileSync(f, "utf8");

const css = read("portada-extra.css");
assert.ok(css.includes(".match-card .match-team img{width:28px;height:28px"),
  "escudo de proximo partido compacto 28px");
assert.ok(css.includes(".match-card .match-photo{") &&
  css.includes("aspect-ratio:16/9"), "foto de partido con hueco 16/9");
assert.ok(css.includes(".match-card .match-teams{display:grid"),
  "equipos en rejilla como el directo");
assert.ok(css.includes(".match-card .match-meta{"),
  "meta de partido legible");
/* La hoja sigue siendo la ultima de la portada: gana a .card img. */
const index = read("index.html");
assert.ok(/accesibilidad\.css"><link rel="stylesheet" href="\.\/portada-extra\.css">\s*<\/head>/.test(index),
  "portada-extra.css cierra el head de la portada");

const js = read("portada.js");
assert.ok(js.includes("im.width=28;im.height=28"),
  "escudo con dimensiones en JS");
assert.ok(js.includes("img.width=960;img.height=540"),
  "foto de partido con dimensiones en JS");
assert.ok(!js.includes('fetch("./noticias.json",{cache:'),
  "noticias.json sin no-store/no-cache (preload reutilizable)");
assert.ok(index.includes(
  '<link rel="preload" as="fetch" href="./noticias.json" crossorigin fetchpriority="high">'),
  "preload de noticias intacto");
assert.ok(js.includes('fetch("./datos_proximos.json",{cache:"no-cache"'),
  "proximos partidos conserva frescura");

/* Tamanos que no deben engordar: portada y Carrera tras v105. */
assert.ok(Buffer.byteLength(index) < 29000,
  "index.html ligero: " + Buffer.byteLength(index));
assert.ok(Buffer.byteLength(read("modo-carrera.html")) < 26500,
  "modo-carrera.html ligero");

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 108,
  "SW v108 o posterior");
assert.ok(sw.includes('"./portada-extra.css"') &&
  sw.includes('"./portada.js"'), "piezas de portada en precache");

/* Directo 10s y contador privado intactos. */
assert.ok(read("marcadores.js").includes("liveSoon?10000:60000"),
  "directo 10s intacto");
assert.ok(read("visitas.js").includes("PRIVADO"),
  "contador privado intacto");
console.log("perf-portada-partidos-css OK");
