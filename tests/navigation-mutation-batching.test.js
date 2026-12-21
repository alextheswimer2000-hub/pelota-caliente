// El observador de navegación debe agrupar inserciones y cancelar su respaldo.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const nav = fs.readFileSync(path.join(root, "navegacion.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(nav, /var pending = new Set\(\)/, "La cola deduplica nodos");
assert.match(nav, /pending\.add\(n\)/, "Los nodos se añaden al conjunto");
assert.match(nav, /fallbackTimer = setTimeout\(flush, 1000\)/, "Existe respaldo si rAF no se ejecuta");
assert.match(nav, /clearTimeout\(fallbackTimer\)/, "Se cancela el respaldo tras vaciar por rAF");
assert.match(nav, /var nodeSet = new Set\\(nodes\\)/, "La deduplicación usa un conjunto");
assert.match(nav, /nodeSet\\.has\\(parent\\)/, "Descarta nodos contenidos en otro nodo añadido");
assert.match(nav, /roots\.forEach\(scan\)/, "Solo se escanean raíces no redundantes");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 127, "La PWA renueva caché");
console.log("navigation-mutation-batching.test.js OK");
