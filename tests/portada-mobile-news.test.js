// Regresión del diseño de tarjetas de noticias de la portada en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "portada-extra.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const marker = css.lastIndexOf("PORTADA NOTICIAS MOVIL V117");
assert.ok(marker >= 0, "Existe el bloque responsive de tarjetas de noticias");
const fix = css.slice(marker);
assert.ok(fix.includes("@media(max-width:620px)"), "Hay reglas específicas para móvil");
assert.ok(fix.includes(".card .news-image{"), "Las imágenes tienen formato móvil propio");
assert.ok(fix.includes("aspect-ratio:16/9"), "Las imágenes mantienen proporción estable");
assert.ok(fix.includes(".card h3{"), "Los titulares tienen jerarquía tipográfica");
assert.ok(fix.includes("-webkit-line-clamp:4"), "Los resúmenes largos no alargan en exceso las tarjetas");
assert.ok(fix.includes("#destacada .featured"), "La noticia destacada también se adapta");
assert.ok(fix.includes("@media(max-width:360px)"), "Hay ajuste para móviles estrechos");
for (const id of ["noticias","noticias-mercado","noticias-futbol","noticias-basket","noticias-nba","noticias-acb","noticias-euroliga","noticias-deportes"]) {
  assert.ok(html.includes('id="' + id + '"'), "Existe el contenedor #" + id);
}
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 117, "La PWA renueva caché");
console.log("portada-mobile-news.test.js OK");
