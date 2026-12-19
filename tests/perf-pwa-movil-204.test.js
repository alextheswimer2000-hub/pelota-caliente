/* Tanda rendimiento/PWA/movil tras PR #203 (SW v64):
   - Cabecera bajo el notch en la app iOS instalada (hueco superior
     del body, franja opaca y sticky pegado bajo el safe-area).
   - SW que no pierde el offline al actualizar sin red: precache
     nucleo obligatorio si habia version anterior y activate sin
     borrar caches anteriores si la nueva esta incompleta.
   - Anclas sin tapar por la barra inferior (scroll-padding-bottom
     y scroll-margin del destino).
   - Aviso de version nueva por encima de la pila de botones fijos
     en movil y arrinconado en escritorio.
   - Boton de menu que alterna y cierre visible dentro del drawer.
   Ejecutar: node tests/perf-pwa-movil-204.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const a11y = read("accesibilidad.css");
for (const needle of [
  "body{padding-top:env(safe-area-inset-top,0px)}",
  "body::before{content:\"\";position:fixed;top:0",
  "height:env(safe-area-inset-top,0px);background:#10131b",
  "body>header{top:env(safe-area-inset-top,0px)}",
  "scroll-margin-top:calc(84px + env(safe-area-inset-top,0px))",
  "scroll-margin-bottom:calc(92px + env(safe-area-inset-bottom,0px))",
  "html:has(.pc-fantasy-bottom)",
  "bottom:calc(208px + env(safe-area-inset-bottom,0px))!important",
  "#pc-update-toast{left:auto!important;right:16px!important",
]) {
  assert(a11y.includes(needle), "accesibilidad.css sin: " + needle);
}

const barra = read("barra-inferior.css");
assert(barra.includes("html:has(#pcSiteNav)"),
  "scroll-padding-bottom solo en paginas con barra inferior");
assert(barra.includes(
  "scroll-padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))"),
  "anclas por encima de la barra inferior");

const nav = read("navegacion.js");
assert(nav.includes("t(!isOpen())"), "el boton de menu alterna");
assert(!nav.includes('b.addEventListener("click", function () { t(true); })'),
  "el boton de menu ya no solo abre");
assert(nav.includes("pc-drawer-close"), "cierre visible dentro del drawer");
assert(nav.includes("closeBtn.addEventListener"),
  "el cierre del drawer cierra de verdad");

const navCss = read("navegacion.css");
assert(navCss.includes("#pcDrawer .pc-drawer-close"),
  "estilo del cierre del drawer");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 64,
  "SW v64 o posterior");
assert(sw.includes("const CORE_SHELL = ["), "nucleo offline definido");
for (const core of ['"./"', '"./404.html"', '"./manifest.json"',
  '"./accesibilidad.css"', '"./navegacion.css"', '"./navegacion.js"']) {
  assert(sw.includes(core), "CORE_SHELL sin " + core);
}
assert(sw.includes("precache nucleo incompleto"),
  "instalacion abortada si el nucleo falla con version anterior");
assert(sw.includes("if (core.some((hit) => !hit)) return;"),
  "activate no borra caches anteriores sin nucleo en la nueva");

console.log("perf-pwa-movil-204: OK");
