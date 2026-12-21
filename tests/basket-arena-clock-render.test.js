// Basket Arena solo debe repintar el reloj cuando cambia el segundo visible.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const js = fs.readFileSync(path.join(root, "basket-arena.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(js, /const nextRemaining=Math\.max\(0,Math\.ceil\(\(gameStartAtMs\+mode\*1000-\(Date\.now\(\)\+gameClockOffsetMs\)\)\/1000\)\)/, "El reloj sigue calculado desde la hora real");
assert.match(js, /if\(nextRemaining!==remaining\)\{remaining=nextRemaining;\$\('time'\)\.textContent=remaining;\$\('focusTime'\)\.textContent=remaining;\}/, "Solo actualiza la interfaz cuando cambia el segundo");
assert.match(js, /\},250\);if\(activeDuelMatch\)/, "El intervalo mantiene una comprobación frecuente del límite");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 129, "La PWA renueva caché");
console.log("basket-arena-clock-render.test.js OK");
