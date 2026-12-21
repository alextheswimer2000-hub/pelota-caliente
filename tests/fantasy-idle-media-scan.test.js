// Fantasy aplaza el escaneo de medios no críticos hasta tiempo idle.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "fantasy.html"), "utf8");
const nav = fs.readFileSync(path.join(root, "navegacion.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(html, /<body data-pc-defer-initial-media-scan>/, "Fantasy aplaza el escaneo global de medios");
assert.match(nav, /data-pc-defer-initial-media-scan[\s\S]{0,350}requestIdleCallback\(initialScan/, "El escaneo se agenda en tiempo idle");
assert.match(nav, /new MutationObserver/, "Los medios insertados dinámicamente siguen observados");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 130, "La PWA renueva caché");
console.log("fantasy-idle-media-scan.test.js OK");
