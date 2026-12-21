// La suscripción, compartir y publicidad se inicializan en tiempo idle.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const subscription = fs.readFileSync(path.join(root, "suscripcion-compartir.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(subscription, /function programarInicio\(\)[\s\S]{0,260}requestIdleCallback\(iniciar, \{ timeout: 1800 \}\)/, "El bloque no crítico se programa en tiempo idle");
assert.match(subscription, /setTimeout\(iniciar, 900\)/, "Hay respaldo para navegadores sin requestIdleCallback");
assert.match(subscription, /DOMContentLoaded", programarInicio/, "La inicialización espera al DOM");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 132, "La PWA renueva caché");
console.log("subscription-idle-init.test.js OK");
