// La portada no debe bloquear el parser con sus scripts principales.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const main = html.indexOf('<script defer src="./portada.js"></script>');
const startup = html.indexOf('<script defer src="./portada-arranque.js"></script>');
assert.ok(main >= 0, "El script principal de portada usa defer");
assert.ok(startup > main, "El arranque diferido conserva el orden posterior al script principal");
assert.ok(!/<script async[^>]+(?:portada|portada-arranque)\.js/.test(html), "No se altera el orden mediante async");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 124, "La PWA renueva caché");
console.log("portada-deferred-scripts.test.js OK");
