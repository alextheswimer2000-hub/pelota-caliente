/* Actualizacion forzada de la PWA (SW v50):
   - Todas las paginas registran el SW con updateViaCache:"none":
     la comprobacion de sw.js nunca sale de la cache HTTP (en
     GitHub Pages podia servir un sw.js viejo y la app instalada
     se quedaba dias en la version anterior).
   - Tras registrar, cada pagina pide registration.update() en el
     propio load, y navegacion.js chequea tambien al cargar (no
     solo al volver a la pestana o recuperar conexion), sin gastar
     el cupo de 30 min si aun no habia registro.
   - Portada: en la rejilla, de baloncesto solo Baloncesto y
     Basket Arena; el menu no tapa el logo (ver tambien
     portada-cabecera-rejilla.test.js).
   Ejecutar: node tests/pwa-actualizacion-forzada-176.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 50,
  "SW v50 o posterior");
assert(sw.includes("self.skipWaiting()"), "install con skipWaiting");
assert(sw.includes("self.clients.claim()"), "activate con clients.claim");

const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
let registered = 0;
for (const page of pages) {
  const html = read(page);
  if (!html.includes("serviceWorker.register(")) continue;
  registered += 1;
  assert(!/serviceWorker\.register\("[^"]*"\)/.test(html) &&
    !/serviceWorker\.register\(base\+"sw\.js"\)/.test(html),
    page + ": registro sin updateViaCache (cache HTTP)");
  assert(html.includes('{updateViaCache:"none"}'),
    page + ': falta updateViaCache:"none"');
  assert(html.includes(".then(r=>r.update())") ||
    html.includes(".then(function(r){return r.update();})"),
    page + ": falta registration.update() tras registrar en load");
}
assert(registered >= 22, "22+ paginas registran el SW (estadisticas se sumo en v56)");

const nav = read("navegacion.js");
assert(nav.includes("checkUpdate();\n  if (document.readyState"),
  "navegacion.js chequea actualizacion al cargar");
assert(nav.includes('window.addEventListener("load", checkUpdate)'),
  "rechequeo en load si aun no habia registro");
assert(nav.includes("lastCheck = 0;"),
  "sin registro o sin red no se gasta el cupo de 30 min");
assert(nav.includes('document.addEventListener("visibilitychange"') &&
  nav.includes('window.addEventListener("online", checkUpdate)'),
  "chequeos al volver a la pestana y al recuperar conexion intactos");
assert(nav.includes('id = "pc-update-toast"') ||
  nav.includes('"pc-update-toast"'),
  "aviso de version nueva intacto (nunca recarga solo)");

const index = (read("index.html")+read("portada.css")+read("portada.js")+read("portada-inicio.css")+read("portada-extra.css")+read("portada-arranque.js")+read("portada-extra.css")+read("portada-arranque.js"));
const rejilla = index.match(
  /<div class="home-shortcuts"[\s\S]*?<\/div>/)[0];
assert(rejilla.includes('href="#baloncesto"') &&
  rejilla.includes("<b>Baloncesto</b>"), "tile Baloncesto en la rejilla");
assert(rejilla.includes('href="./basket-arena.html"') &&
  rejilla.includes("<b>Basket Arena</b>"), "tile Basket Arena en la rejilla");
for (const fuera of ['href="#nba"', 'href="#acb"', 'href="#euroliga"',
  "<b>NBA</b>", "<b>Liga ACB</b>", "<b>Euroliga</b>"]) {
  assert(!rejilla.includes(fuera), "fuera de la rejilla: " + fuera);
}
assert(index.includes("portada-extra.css"), "CSS de cabecera cacheable (v105)");
assert(index.includes("@media(max-width:1280px){.top{padding-left:78px}}"),
  "hueco para el boton de menu junto al logo en ordenador");
assert(index.includes(
  "#pcDrawerBtn{top:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}"),
  "boton del drawer abajo en movil, lejos del logo");

console.log("pwa-actualizacion-forzada-176: OK");
