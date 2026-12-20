/* Rendimiento: enlaces legales del 404 en rutas profundas, prefetch
   tactil prudente y preconnect temprano en portada.
   - 404: GitHub Pages lo sirve en cualquier ruta; el footer legal no
     llevaba data-path y el script corria antes de parsear el footer,
     asi que en /pelota-caliente/a/b/... los legales apuntaban a
     /pelota-caliente/a/b/aviso-legal.html (roto). Ahora el script va
     tras el footer, los legales llevan data-path y los assets
     relativos del head se re-resuelven desde la raiz.
   - Prefetch tactil: touchstart precargaba al instante (tambien al
     apoyar el dedo para hacer scroll, y juegos de 130-460 KB) y
     pointerover tactil duplicaba el gesto como si fuera hover. Ahora
     espera 70 ms con el dedo quieto, se cancela al mover/cancelar,
     los pesados no se precargan al tacto y pointerover solo es
     raton/lapiz.
   - Portada: los preconnect a Supabase/jsDelivr estaban al final del
     head (tras ~60 KB de CSS) y navegacion.js anadia un segundo
     preconnect a Supabase. Ahora van al principio del head, una vez
     cada uno, y el script no duplica el que ya trae la pagina.
   Ejecutar: node tests/perf-404-tactil-preconnect.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

/* --- 404: comportamiento real del script en ruta profunda --- */
const notFound = read("404.html");
for (const legal of ["aviso-legal.html", "politica-privacidad.html",
  "politica-cookies.html"]) {
  assert(notFound.includes(`href="${legal}" data-path="${legal}"`),
    "404: enlace legal sin data-path: " + legal);
}
assert(notFound.indexOf("pc-legal-footer") < notFound.indexOf("<script>"),
  "404: el script debe ir tras el footer para ver los enlaces legales");

const script = notFound.match(/<script>([\s\S]*?)<\/script>/)[1];
function run404(pathname) {
  const anchors = ["", "marcadores.html", "aviso-legal.html",
    "politica-privacidad.html", "politica-cookies.html"].map((p) => ({
    getAttribute: () => p, href: "",
  }));
  const links = ["./icon.svg", "./manifest.json", "./accesibilidad.css"]
    .map((h) => ({ getAttribute: () => h, href: h }));
  const logo = { src: "" };
  const sandbox = {
    location: { pathname },
    document: {
      getElementById: () => logo,
      querySelectorAll: (sel) => (sel === "[data-path]" ? anchors : links),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return { anchors: anchors.map((a) => a.href),
    links: links.map((l) => l.href), logo: logo.src };
}
let r = run404("/pelota-caliente/a/b/pagina-que-no-existe");
assert.deepStrictEqual(r.anchors, ["/pelota-caliente/",
  "/pelota-caliente/marcadores.html", "/pelota-caliente/aviso-legal.html",
  "/pelota-caliente/politica-privacidad.html",
  "/pelota-caliente/politica-cookies.html"],
  "404 profundo: legales resueltos desde la raiz del repo");
assert.deepStrictEqual(r.links, ["/pelota-caliente/icon.svg",
  "/pelota-caliente/manifest.json", "/pelota-caliente/accesibilidad.css"],
  "404 profundo: assets del head resueltos desde la raiz");
assert.strictEqual(r.logo, "/pelota-caliente/icon.svg");
r = run404("/a/b/pagina-que-no-existe");
assert.strictEqual(r.anchors[2], "/aviso-legal.html",
  "404 profundo sin subdirectorio: legal desde la raiz del dominio");
r = run404("/pelota-caliente");
assert.strictEqual(r.anchors[2], "/pelota-caliente/aviso-legal.html",
  "404 en /pelota-caliente sin barra final: legal bajo el repo");

/* --- Prefetch tactil prudente --- */
const nav = read("navegacion.js");
assert(!nav.includes("prefetch(targetPath(event))"),
  "touchstart ya no precarga al instante");
assert(nav.includes("touchTimer = setTimeout"),
  "prefetch tactil con espera");
assert(nav.includes('addEventListener("touchmove", cancelTouchPrefetch'),
  "prefetch tactil se cancela al hacer scroll");
assert(nav.includes('addEventListener("touchcancel", cancelTouchPrefetch'),
  "prefetch tactil se cancela si el gesto se anula");
assert(nav.includes("hoverDelay(path) > 70"),
  "juegos pesados fuera del prefetch tactil");
assert((nav.match(/event\.pointerType !== "mouse"/g) || []).length >= 2,
  "pointerover/pointerout tactiles no cuentan como hover");
assert(nav.includes("hoverTimer = setTimeout"),
  "hover de raton sostenido intacto");
assert(nav.includes("focusTimer = setTimeout"),
  "prefetch por foco intacto");

/* --- Preconnect en portada: temprano, unico y sin duplicar --- */
const index = (read("index.html")+read("portada.css")+read("portada.js"));
const head = index.slice(0, index.indexOf("</head>"));
for (const origin of ["https://dhqyayfjthubyauxfndv.supabase.co",
  "https://cdn.jsdelivr.net"]) {
  const tag = `<link rel="preconnect" href="${origin}" crossorigin>`;
  assert.strictEqual(index.split(tag).length - 1, 1,
    "portada: un solo preconnect a " + origin);
  assert(head.indexOf(tag) >= 0 && head.indexOf(tag) < 1000,
    "portada: preconnect temprano a " + origin +
    " (antes al final del head, tras el CSS)");
}
assert(nav.includes(
  `'link[rel="preconnect"][href="https://dhqyayfjthubyauxfndv.supabase.co"]'`),
  "navegacion.js no duplica el preconnect que ya trae la pagina");

/* SW subido: index/404/navegacion.js van precacheados. */
assert(Number((read("sw.js")
  .match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 36,
  "SW v36 o posterior");

console.log("perf-404-tactil-preconnect OK");
