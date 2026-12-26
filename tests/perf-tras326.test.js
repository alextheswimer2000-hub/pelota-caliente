/* Rendimiento movil tras #326 (SW v147): la portada era la
   pagina larga sin content-visibility; paneles de competicion
   y tarjetas fuera de pantalla ya no se pintan en movil.
   Ejecutar: node tests/perf-tras326.test.js */
const fs = require("fs"), assert = require("assert");
const read = f => fs.readFileSync(f, "utf8");
assert(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 147, "SW v147 o posterior");
const portada = read("portada.css");
assert(portada.includes(".competition-panel{content-visibility:auto"), "paneles competicion content-visibility");
assert(portada.includes(".grid .card,.editorial-item{content-visibility:auto"), "tarjetas portada content-visibility");
assert(portada.includes("@media(max-width:820px)"), "solo movil, escritorio intacto");
console.log("perf-tras326 ok");
