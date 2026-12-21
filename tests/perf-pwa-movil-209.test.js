/* Tanda rendimiento/PWA/movil tras PR #208 (SW v67):
   - equipos.html precacheada (hub de busqueda: sin red abria la
     404); equipo/jugador protegidos de la poda y precargados en
     idle desde la portada en vez de marcadores/clasificaciones,
     que ya estaban en el precache (precarga redundante).
   - Aviso sin conexion en navegacion.js (pildora role=status bajo
     el notch, sin recargar solo) y 404 honesta sin red: dice que
     falta conexion y recarga sola al volver, no "enlace roto".
   - contacto/fantasy con min-height:100svh (la barra del navegador
     movil ya no estira el fondo), estadisticas.html con JSON-LD
     como el resto de indexables y buscadores con
     enterkeyhint="search" (tecla Buscar en el teclado movil).
   Ejecutar: node tests/perf-pwa-movil-209.test.js */
const fs = require("fs");
const assert = require("assert");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (name) => name === "modo-carrera.html"
  ? ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js", "modo-carrera-arranque.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n")
  : fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 67,
  "SW v67 o posterior");
assert(sw.includes('"./equipos.html"'), "equipos precacheada");
assert(sw.includes('"./equipo.html", "./jugador.html"'),
  "fichas protegidas de la poda");

const index = (read("index.html")+read("portada.css")+read("portada.js")+read("portada-inicio.css")+read("portada-extra.css")+read("portada-arranque.js"));
assert(index.includes('var pages=["equipo.html","jugador.html"];'),
  "idle precarga fichas, no paginas ya precacheadas");
assert(!index.includes('var pages=["marcadores.html"'),
  "sin precarga redundante de marcadores");
assert(index.includes("saveData"), "idle respeta ahorro de datos");

const nav = read("navegacion.js");
assert(nav.includes("pc-offline-pill"), "pildora sin conexion");
assert(nav.includes('addEventListener("offline"'), "escucha offline");
assert(nav.includes("Conexión recuperada"), "confirma al volver la red");
assert(nav.includes("safe-area-inset-top"), "pildora bajo el notch");
assert(nav.includes('setAttribute("role", "status")'),
  "aviso accesible role=status");

const nf = read("404.html");
assert(nf.includes("navigator.onLine===false"), "404 detecta sin red");
assert(nf.includes("Estás sin conexión"), "404 honesta sin red");
assert(nf.includes('addEventListener("online"'), "404 recarga al volver la red");
assert(nf.includes("Esta página se ha ido fuera de banda"),
  "404 con red conserva su texto");

for (const page of ["contacto.html", "fantasy.html"]) {
  assert((read(page)+(page==="fantasy.html"?read("fantasy.css"):read("contacto.css"))).includes("min-height:100vh;min-height:100svh"),
    page + " con svh tras vh");
}

const est = read("estadisticas.html");
assert(est.includes('type="application/ld+json"'),
  "estadisticas con JSON-LD");
const ld = est.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert(ld && JSON.parse(ld[1])["@graph"], "JSON-LD de estadisticas valido");

/* Todos los buscadores estaticos con tecla Buscar en movil. */
for (const page of ["index.html", "equipos.html", "equipo.html",
    "estadisticas-jugadores.html", "fantasy.html", "modo-carrera.html"]) {
  const html = read(page);
  const searches = html.match(/<input[^>]*type="search"[^>]*>/g) || [];
  assert(searches.length > 0, page + " tiene buscador");
  for (const tag of searches) {
    assert(tag.includes('enterkeyhint="search"'),
      page + " buscador con enterkeyhint: " + tag.slice(0, 80));
  }
}

console.log("perf-pwa-movil-209: ok");
