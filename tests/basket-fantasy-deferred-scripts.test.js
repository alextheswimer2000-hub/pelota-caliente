// Comprueba que Basket Arena y Fantasy no bloquean el parser con sus scripts principales.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const fantasy = fs.readFileSync(path.join(root, "fantasy.html"), "utf8");
const basket = fs.readFileSync(path.join(root, "basket-arena.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(fantasy, /<script defer src="\.\/fantasy\.js"><\/script>/, "Fantasy carga su script principal con defer");
assert.match(basket, /<script defer src="\.\/basket-arena\.js"><\/script>/, "Basket Arena carga su script principal con defer");
assert.match(fantasy, /rel="preconnect" href="https:\/\/cdn\.jsdelivr\.net"/, "Fantasy anticipa conexión al CDN");
assert.match(fantasy, /rel="preconnect" href="https:\/\/dhqyayfjthubyauxfndv\.supabase\.co"/, "Fantasy anticipa conexión a Supabase");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 122, "La PWA renueva caché");
console.log("basket-fantasy-deferred-scripts.test.js OK");
