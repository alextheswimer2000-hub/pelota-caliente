/* Rendimiento/PWA tras #356 (SW v159):
   - La foto destacada de portada (LCP, eager+fetchPriority high) se
     descubre solo tras descargar noticias.json y ejecutar portada.js,
     y su host no tenia conexion anticipada: DNS+TLS caian en serie
     tras el JSON. En las 100 noticias del 2026-12-28 los hosts de
     imagen dominantes eran imagenes2.mundodeportivo.com (25),
     objetos-xlk.estaticos-marca.com (14), img.asmedia.epimg.net (11)
     y www.relevo.com (11): preconnect a los dos primeros y
     dns-prefetch a los otros dos, sin crossorigin porque las <img>
     van en modo no-cors y un preconnect CORS no se reutiliza.
   - Marcadores ya anticipaba crests.football-data.org pero con
     crossorigin, inutil para los <img> de escudos (no-cors).
   - Calendario pinta escudos como contenido principal y no anticipaba
     ese host en absoluto.
   Ejecutar: node tests/rendimiento-tras356.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = (n) => fs.readFileSync(path.join(__dirname, "..", n), "utf8");

const index = read("index.html");
for (const host of ["imagenes2.mundodeportivo.com", "objetos-xlk.estaticos-marca.com"])
  assert.ok(index.includes(`<link rel="preconnect" href="https://${host}">`),
    "portada: preconnect no-cors a " + host);
for (const host of ["img.asmedia.epimg.net", "www.relevo.com"])
  assert.ok(index.includes(`<link rel="dns-prefetch" href="https://${host}">`),
    "portada: dns-prefetch a " + host);
assert.ok(!/rel="(?:preconnect|dns-prefetch)" href="https:\/\/(?:imagenes2\.mundodeportivo\.com|objetos-xlk\.estaticos-marca\.com|img\.asmedia\.epimg\.net|www\.relevo\.com)" crossorigin/.test(index),
  "portada: hints de imagen sin crossorigin (img no-cors)");

for (const pagina of ["marcadores.html", "calendario.html"]) {
  const html = read(pagina);
  assert.ok(html.includes('<link rel="preconnect" href="https://crests.football-data.org">'),
    pagina + ": preconnect no-cors a escudos");
  assert.ok(!html.includes('href="https://crests.football-data.org" crossorigin'),
    pagina + ": sin preconnect CORS inutil para escudos");
}

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 159,
  "SW v159 o posterior");

console.log("rendimiento-tras356.test.js OK");
