// Regresión de los buscadores y filtros de portada en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "portada-extra.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const js = fs.readFileSync(path.join(root, "portada.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const marker = css.lastIndexOf("BUSCADORES Y FILTROS MOVIL V119");
assert.ok(marker >= 0, "Existe el bloque responsive de buscadores");
const fix = css.slice(marker);
assert.ok(fix.includes("@media(max-width:620px)"), "Hay reglas específicas para móvil");
assert.ok(fix.includes("#ultimas .searchbar"), "El filtro de última hora tiene diseño móvil");
assert.ok(fix.includes("#busqueda-global .global-search-input"), "El buscador global tiene diseño móvil");
assert.ok(fix.includes("font-size:16px"), "Los campos evitan el zoom automático en iOS");
assert.ok(fix.includes("min-height:42px"), "Los campos tienen altura táctil suficiente");
assert.ok(fix.includes("flex-wrap:nowrap"), "Los filtros globales conservan una fila desplazable");
assert.ok(fix.includes("overflow-x:auto"), "Los filtros se pueden desplazar horizontalmente");
assert.ok(fix.includes("grid-template-columns:minmax(0,1fr)"), "Los resultados se apilan en móvil");
assert.ok(fix.includes("@media(max-width:360px)"), "Hay ajuste para pantallas estrechas");
for (const id of ["buscador","limpiar-busqueda","resultado-busqueda","busqueda-global-input","busqueda-global-clear","busqueda-global-results","busqueda-global-status"]) {
  assert.ok(html.includes('id="' + id + '"'), "Existe el control #" + id);
}
for (const token of ["function buscarNoticias","buscador.addEventListener","applyGlobalSearchFilter","globalSearchInput.addEventListener"]) {
  assert.ok(js.includes(token), "Se conserva la lógica " + token);
}
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 119, "La PWA renueva caché");
console.log("portada-mobile-search.test.js OK");
