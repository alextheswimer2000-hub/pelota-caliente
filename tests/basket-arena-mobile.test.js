// Regresión de la barra superior de Basket Arena en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "basket-arena.css"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.ok(css.includes("BASKET MOBILE TOOLBAR V114"), "Existe el bloque responsive de la barra del juego");
assert.ok(css.includes(".arena-top{display:grid;grid-template-columns:minmax(0,1fr)"), "La cabecera móvil usa filas estables");
assert.ok(css.includes(".arena-tools .sound-toggle{min-height:40px"), "Los controles tienen objetivos táctiles de 40px");
assert.ok(css.includes(".arena-tools .live{margin-left:auto;white-space:nowrap}"), "El estado no comprime las etiquetas de los botones");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 114, "La PWA invalida la caché anterior para recibir el CSS nuevo");
console.log("basket-arena-mobile.test.js OK");
