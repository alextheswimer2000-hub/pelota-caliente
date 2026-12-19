/* Tanda rendimiento/accesibilidad/SEO tras PR #123: la capa compartida
   debe declarar esquema oscuro, preferencias del sistema e impresion;
   navegacion.js debe diferir medios fuera de pantalla sin tocar el
   LCP y proteger enlaces a otra pestana; el sitemap debe listar las
   fichas indexables de equipo y jugador. */
const fs = require("fs");
const assert = require("assert");
const css = fs.readFileSync("accesibilidad.css", "utf8");
const js = fs.readFileSync("navegacion.js", "utf8");
const sm = fs.readFileSync("sitemap.xml", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");
for (const m of ["color-scheme:dark", "overflow-x:clip",
  "prefers-contrast:more", "prefers-reduced-transparency:reduce",
  "prefers-reduced-data:reduce", "@media print", ".pc-sr-only"]) {
  assert(css.includes(m), "accesibilidad.css sin " + m);
}
assert.strictEqual(css.split("{").length, css.split("}").length,
  "llaves CSS desequilibradas");
for (const m of ["loading", "lazy", "decoding", "noopener",
  "MutationObserver", "data-pc-eager"]) {
  assert(js.includes(m), "navegacion.js sin " + m);
}
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
assert.strictEqual(new Set(urls).size, urls.length, "sitemap con duplicados");
for (const p of ["equipo.html", "jugador.html"]) {
  assert(urls.some((u) => u.endsWith("/" + p)), "sitemap sin " + p);
}
assert(!urls.some((u) => u.endsWith("404.html")), "404 no va en sitemap");
assert(/pelota-caliente-v\d+/.test(sw), "SW sin version de cache");
console.log("perf-a11y-seo OK (" + urls.length + " urls)");
