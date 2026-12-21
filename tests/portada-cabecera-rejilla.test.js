/* Arreglo urgente de portada (captura de Alejandro, 2026-12-19):
   - En la rejilla de accesos rapidos, de baloncesto solo salen el
     apartado Baloncesto y el juego Basket Arena: fuera los tiles
     NBA/Liga ACB/Euroliga (sus secciones y noticias siguen dentro
     de Baloncesto, con su subnav).
   - La cabecera/menu no tapa logo ni hero: hueco para el boton de
     menu en ordenador, margen de ancla segun la altura real de la
     cabecera sticky y, en movil/tablet, cabecera no fija con el
     boton del drawer abajo a la izquierda.
   Ejecutar: node tests/portada-cabecera-rejilla.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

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
/* Las secciones de baloncesto y su subnav no se borran. */
for (const id of ['id="baloncesto"', 'id="nba"', 'id="acb"',
  'id="euroliga"', 'id="noticias-nba"', 'id="noticias-acb"',
  'id="noticias-euroliga"', "basket-subnav"]) {
  assert(index.includes(id), "seccion conservada: " + id);
}
/* Cabecera sin solapes. */
assert(index.includes("portada-extra.css"), "CSS de cabecera cacheable (v105)");
assert(index.includes("html{scroll-padding-top:136px}"),
  "margen de ancla de ordenador segun cabecera sticky");
assert(index.includes("@media(max-width:1280px){.top{padding-left:78px}}"),
  "hueco para el boton de menu junto al logo en ordenador");
assert(index.includes("header{position:static}"),
  "cabecera no fija en movil/tablet");
assert(index.includes(
  "#pcDrawerBtn{top:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}"),
  "boton del drawer abajo en movil, lejos del logo y del hero");
/* El bloque va tras el CSS compartido para ganar a accesibilidad.css. */
assert(index.indexOf('href="./portada-extra.css"') >
  index.indexOf('href="./accesibilidad.css"'),
  "el arreglo gana al scroll-padding de 84px compartido");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 43,
  "SW v43 o posterior para servir la portada arreglada");

console.log("portada-cabecera-rejilla: OK");
