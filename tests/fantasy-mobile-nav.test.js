// Regresión de la navegación inferior de Fantasy en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "fantasy.css"), "utf8");
const html = fs.readFileSync(path.join(root, "fantasy.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const marker = css.lastIndexOf("Fantasy móvil V115");
assert.ok(marker >= 0, "Existe la corrección responsive de Fantasy");
const fix = css.slice(marker);
assert.ok(fix.includes(".pc-fantasy-bottom{\n  display:grid!important"), "La navegación inferior vence la regla anterior display:none!important");
assert.ok(fix.includes("body{padding-bottom:calc(92px + env(safe-area-inset-bottom))!important}"), "Se reserva espacio para que la barra no tape contenido");
assert.ok(fix.includes("grid-template-columns:repeat(4,minmax(0,1fr))"), "Los cuatro accesos tienen columnas adaptables");
assert.ok(html.includes('<nav class="pc-fantasy-bottom" aria-label="Fantasy">'), "La barra inferior está presente en Fantasy");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 115, "La PWA invalida la caché anterior");
console.log("fantasy-mobile-nav.test.js OK");
