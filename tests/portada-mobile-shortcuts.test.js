// Regresión: los accesos rápidos antiguos se retiraron de la portada.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "portada-extra.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(!html.includes('class="home-shortcuts"'), "La portada no recupera el bloque de accesos rápidos retirado");
assert.ok(!css.includes(".home-shortcuts"), "No quedan estilos activos del bloque retirado");
console.log("portada-mobile-shortcuts.test.js OK");
