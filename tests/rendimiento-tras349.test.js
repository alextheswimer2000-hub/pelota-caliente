// Rendimiento tras #349: sw.js sin el historial de versiones en comentario
// (18 KB que cada cliente descargaba en cada chequeo de actualizacion).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

assert.ok(
  Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 156,
  "SW v156 o posterior"
);
assert.ok(sw.length < 30000, `sw.js adelgazado (${sw.length} bytes)`);
assert.ok(!sw.includes("v50: actualizacion forzada"), "historial viejo fuera");
// La logica sigue entera: precache, estrategias y poda de caches viejas.
for (const token of ["APP_SHELL", "addEventListener(\"fetch\"", "addEventListener(\"activate\"", "pelota-caliente-"]) {
  assert.ok(sw.includes(token), `sw conserva ${token}`);
}
console.log("rendimiento-tras349 OK");
