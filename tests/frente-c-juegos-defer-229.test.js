/* Frente C (rendimiento/juegos): juegos.html y porra.html dejan de
   bloquear el parser con Supabase. Patron Basket/Fantasy: CDN+guarda
   con defer (orden respetado, corren antes de DOMContentLoaded) y el
   script principal arranca en DOMContentLoaded. Dos trampas cubiertas:
   - cuenta.js (defer) puede emitir pelota:identidad antes del arranque:
     un listener temprano guarda el username y el principal lo recoge.
   - En juegos, community-rewards.js va DESPUES de la guarda: si fuera
     antes, al ejecutarse no habria window.supabase y la ruleta no
     conectaria hasta que community-points emitiera supabase-ready
     (tras load + idle), dejando el boton sin pintar segundos.
   Ejecutar: node tests/frente-c-juegos-defer-229.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (n) => { const base = fs.readFileSync(n, "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";

for (const page of ["juegos.html", "porra.html"]) {
  const html = read(page);
  assert(!html.includes(`<script src="${CDN}">`),
    `${page}: sin CDN bloqueante`);
  assert(!html.includes('<script src="./supabase-guard.js">'),
    `${page}: sin guarda bloqueante`);
  const cdn = html.indexOf(`<script defer src="${CDN}"></script>`);
  const guard = html.indexOf('<script defer src="./supabase-guard.js"></script>');
  assert(cdn >= 0 && guard > cdn, `${page}: defer CDN antes que guarda`);
  assert(html.includes('document.addEventListener("DOMContentLoaded",()=>{'),
    `${page}: arranque en DOMContentLoaded`);
  /* Identidad temprana registrada antes de los defer y recogida al arrancar. */
  const early = html.indexOf("window.__pcIdentidadUsername");
  assert(early >= 0 && early < cdn,
    `${page}: listener de identidad antes de los defer`);
  assert(html.includes("myUsername=window.__pcIdentidadUsername||"),
    `${page}: el principal recoge la identidad temprana`);
  /* v92: el principal va en JS cacheable enlazado en su punto y su
     cierre del DOMContentLoaded cierra el archivo. */
  assert(html.includes(`<script src="./${page.replace(".html", ".js")}"></script>`),
    `${page}: script principal externo en su punto`);
  assert(html.trimEnd().endsWith("});"),
    `${page}: cierre del arranque al final del JS`);
}

/* Ruleta: rewards despues de la guarda, una sola vez. */
const juegos = read("juegos.html");
assert(juegos.split("community-rewards.js").length - 1 === 1,
  "juegos: community-rewards una sola vez");
assert(
  juegos.indexOf('<script defer src="./community-rewards.js"></script>') >
    juegos.indexOf('<script defer src="./supabase-guard.js"></script>'),
  "juegos: ruleta tras Supabase+guarda");

/* SW renovado para que la PWA recoja las paginas precacheadas nuevas. */
const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 79,
  "SW v79 o posterior");

console.log("frente-c-juegos-defer-229: OK");
