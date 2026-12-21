// La carga compartida de medios debe usar un solo MutationObserver y un solo escaneo.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const nav = fs.readFileSync(path.join(root, "navegacion.js"), "utf8");
const subscription = fs.readFileSync(path.join(root, "suscripcion-compartir.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(nav, /observer\.observe\(document\.body, \{ childList: true, subtree: true \}\);[\s\S]{0,180}window\.__pcNavigationMediaObserver = true;/, "Navegación anuncia su observador de medios");
assert.match(subscription, /if \(!window\.__pcNavigationMediaObserver\) vigilarImagenes\(\);/, "Suscripción solo usa el observador propio como respaldo");
assert.ok(!/\n\s*vigilarImagenes\(\);/.test(subscription), "No duplica el escaneo en páginas con navegación");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 131, "La PWA renueva caché");
console.log("shared-lazy-media-observer.test.js OK");
