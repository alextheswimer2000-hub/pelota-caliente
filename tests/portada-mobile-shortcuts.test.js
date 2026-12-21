// Regresión de los accesos rápidos de portada en móvil.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "portada-extra.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const start = css.lastIndexOf("PORTADA MOVIL SHORTCUTS V116");
assert.ok(start >= 0, "Existe el bloque responsive de accesos rápidos");
const fix = css.slice(start);
assert.ok(fix.includes(".home-shortcuts{grid-template-columns:repeat(2,minmax(0,1fr))"), "Dos columnas en móvil");
assert.ok(fix.includes(".home-shortcuts small{display:block"), "Las descripciones vuelven a mostrarse");
assert.ok(fix.includes("grid-template-columns:29px minmax(0,1fr)"), "Se adapta a móviles estrechos");
const shortcuts = html.match(/<div class="home-shortcuts"[\\s\\S]*?<\\/div>/)?.[0] || "";
assert.strictEqual((shortcuts.match(/<a(?:\\s|>)/g) || []).length, 8, "Conserva los ocho accesos rápidos");
assert.ok(sw.includes('const CACHE_NAME = "pelota-caliente-v116"'), "La PWA renueva caché");
console.log("portada-mobile-shortcuts.test.js OK");
