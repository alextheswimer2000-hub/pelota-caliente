/* Tanda rendimiento/PWA/móvil/accesibilidad tras PR #189 (SW v58):
   - El botón de menú (☰ fijo) tapaba el logo en todas las páginas con
     drawer menos la portada. Reserva compartida en navegacion.css y,
     en móvil con barra inferior, botón abajo como en portada.
   - Icono maskable a sangre completa (el icon.svg con esquinas
     redondeadas y transparencia se recortaba mal como maskable).
     Los PNG reales siguen bloqueados: el conector de GitHub solo
     sube texto UTF-8 y los icon-*.png del repo son base64 en texto;
     apuntar el manifest a ellos rompería la instalación.
   - Precache de las pestañas de la barra inferior que faltaban.
   - Sin desenfoques caros en móvil (cabecera, barra, drawer).
   Ejecutar: node tests/perf-pwa-movil-191.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 58,
  "SW v58 o posterior");
for (const pieza of ["./clasificaciones.html", "./juegos.html",
  "./icon-maskable.svg"]) {
  assert(sw.includes('"' + pieza + '"'), pieza + " precacheado");
}
assert(!sw.includes('"./modo-carrera.html",\n  "./clasificaciones.html"'),
  "Carrera (460 KB) sigue fuera del precache");

/* Manifest: maskable propio a sangre completa, any sigue en icon.svg. */
const manifest = JSON.parse(read("manifest.json"));
const maskable = manifest.icons.find((i) => (i.purpose || "").includes("maskable"));
assert(maskable && maskable.src === "./icon-maskable.svg",
  "manifest maskable debe ser icon-maskable.svg");
assert(manifest.icons.some((i) => i.purpose === "any" &&
  i.src === "./icon.svg"), "manifest any sigue en icon.svg");
const mask = read("icon-maskable.svg");
assert(mask.includes('<rect width="512" height="512" fill="url(#bg)"/>'),
  "maskable: fondo a sangre completa, sin esquinas transparentes");
assert(mask.includes("scale(0.78)"),
  "maskable: contenido dentro de la zona segura del 80%");
assert(!mask.includes('rx="104"'), "maskable sin rect redondeado");

/* Menú sin solapes. */
const nav = read("navegacion.css");
assert(nav.includes("header .top{padding-left:78px}"),
  "reserva compartida del botón de menú en la fila del logo");
assert(nav.includes("body:has(#pcSiteNav) #pcDrawerBtn"),
  "en móvil con barra inferior el botón baja, como en portada");
assert(nav.includes("body:has(#pcSiteNav) header .top{padding-left:14px}"),
  "con el botón abajo la cabecera recupera su ancho");
assert(nav.includes("body:has(.pc-fantasy-bottom) .sidebar"),
  "Fantasy reserva hueco en su sidebar");
assert(nav.includes("#pcDrawer{height:100dvh;overscroll-behavior:contain;"),
  "drawer con altura dinámica y sin arrastrar el fondo");
assert(nav.includes("html.pc-drawer-open{overflow:hidden}"),
  "fondo bloqueado con el drawer abierto");

/* JS del drawer: clase de bloqueo y etiqueta según estado. */
const js = read("navegacion.js");
assert(js.includes('classList.toggle("pc-drawer-open", o)'),
  "navegacion.js bloquea el scroll del fondo");
assert(js.includes('o ? "Cerrar menú" : "Abrir menú"'),
  "etiqueta del botón según estado");

/* Rendimiento móvil: sin backdrop-filter en piezas fijas/sticky. */
assert(nav.includes("#pcDrawerBtn,#pcDrawerBackdrop{backdrop-filter:none;"),
  "drawer sin desenfoque en móvil");
assert(read("barra-inferior.css").includes(
  "#pcSiteNav{backdrop-filter:none;"),
  "barra inferior sin desenfoque en móvil");
assert(read("accesibilidad.css").includes(
  "header{backdrop-filter:none!important;"),
  "cabeceras sticky sin desenfoque en móvil en todas las páginas");

console.log("perf-pwa-movil-191 OK");
