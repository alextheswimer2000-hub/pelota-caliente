/* Rendimiento tras #320 (SW v145): porra y estadísticas eran las
   listas largas sin content-visibility en móvil.
   Ejecutar: node tests/rendimiento-tras320.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = (n) => fs.readFileSync(path.join(__dirname, "..", n), "utf8");

assert.ok(read("porra.css").includes(
  "@media(max-width:820px){.match,.rank{content-visibility:auto"),
  "porra content-visibility móvil");
assert.ok(read("estadisticas.css").includes(
  "@media(max-width:820px){.card,.row{content-visibility:auto"),
  "estadisticas content-visibility móvil");
const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 145,
  "SW v145 o posterior");
for (const pieza of ["./porra.css", "./estadisticas.css"])
  assert.ok(sw.includes('"' + pieza + '"'), pieza + " precacheado/protegido");

console.log("rendimiento-tras320.test.js OK");
