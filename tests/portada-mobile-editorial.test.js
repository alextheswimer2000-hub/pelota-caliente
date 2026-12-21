// Regresión del bloque editorial de portada en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "portada-extra.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const js = fs.readFileSync(path.join(root, "portada.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const marker = css.lastIndexOf("PORTADA EDITORIAL MOVIL V118");
assert.ok(marker >= 0, "Existe el bloque responsive editorial");
const fix = css.slice(marker);
assert.ok(fix.includes("@media(max-width:720px)"), "El bloque se adapta a móvil");
assert.ok(fix.includes("#portada-editorial .editorial-layout"), "La noticia y sus apoyos se ordenan en una columna");
assert.ok(fix.includes(".editorial-main img"), "La imagen principal tiene reglas propias");
assert.ok(fix.includes("aspect-ratio:16/9"), "La imagen conserva proporción estable");
assert.ok(fix.includes(".editorial-main-copy"), "El texto principal tiene espaciado propio");
assert.ok(fix.includes("-webkit-line-clamp:4"), "El resumen no alarga excesivamente la portada");
assert.ok(fix.includes(".editorial-item"), "Las noticias secundarias tienen tarjetas legibles");
assert.ok(fix.includes("@media(max-width:420px)"), "Hay ajuste para pantallas estrechas");
assert.ok(html.includes('id="portada-editorial"'), "El bloque editorial está presente en portada");
for (const token of ["editorial-layout","editorial-main","editorial-side","editorial-item"]) {
  assert.ok(js.includes(token), "El render editorial mantiene " + token);
}
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 118, "La PWA renueva caché");
console.log("portada-mobile-editorial.test.js OK");
