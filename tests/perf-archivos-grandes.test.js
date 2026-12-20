// Rendimiento de archivos grandes (SW v86):
// - Modo Carrera (509 KB), Basket Arena (177 KB) y Fantasy
//   (140 KB) visitados una vez quedan protegidos de la poda de
//   cache del SW: no se vuelven a bajar enteros en movil ni
//   abren la 404 sin red. La portada como index.html tambien
//   (su clave de cache no es la de "./").
// - El precache NO crece: la primera visita no paga los juegos.
// - carrera-identidad.js (24 KB, bloqueante en Carrera) se
//   precarga desde el head en Carrera y crear-partida, igual que
//   Supabase y la guarda: la descarga arranca con el HTML, no
//   cuando el parser llega al <script> tras 200 KB de CSS.
// Ejecutar: node tests/perf-archivos-grandes.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");
const ok = (cond, msg) => assert.ok(cond, msg);

const sw = read("sw.js");
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 86,
  "SW v86 o posterior");
const shell = sw.slice(sw.indexOf("const APP_SHELL"), sw.indexOf("const CORE_SHELL"));
const protectedPaths = sw.slice(sw.indexOf("const PROTECTED_PATHS"),
  sw.indexOf("let storesSinceTrim"));
for (const page of ["index.html", "modo-carrera.html", "fantasy.html",
  "basket-arena.html"]) {
  ok(protectedPaths.includes('"./' + page + '"'),
    page + " protegida de la poda de cache");
}
for (const game of ["modo-carrera.html", "basket-arena.html", "fantasy.html"]) {
  ok(!shell.includes('"./' + game + '"'),
    game + " sigue fuera del precache (primera visita ligera)");
}

for (const page of ["modo-carrera.html", "crear-partida.html"]) {
  const html = read(page);
  ok(html.includes('<link rel="preload" as="script" href="./carrera-identidad.js">'),
    page + ": carrera-identidad precargada desde el head");
}

console.log("perf-archivos-grandes: ok");
