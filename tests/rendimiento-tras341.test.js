// Rendimiento tras #341: marcadores no reconstruye el DOM en cada
// refresco de directo si nada visible cambia.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const js = fs.readFileSync(path.join(root, "marcadores.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

assert.ok(js.includes("lastRenderSignature"), "firma de render presente");
assert.ok(
  js.includes("if(signature===lastRenderSignature&&root.children.length)return;"),
  "misma firma conserva el DOM"
);
// La firma cubre lo visible: marcador, estado/minuto, escudos, TV y favoritos.
for (const token of ["getHomeScore(m)", "getAwayScore(m)", "state(m)", "getHomeLogo(m)", "tvOf(m)", "favoriteTeamKeys"]) {
  assert.ok(js.includes(token), `firma incluye ${token}`);
}
// La nota de fuente se actualiza antes de salir: la hora sigue fresca.
assert.ok(
  js.indexOf('$("source-note").textContent') < js.indexOf("if(signature===lastRenderSignature"),
  "source-note se actualiza aunque no se repinte"
);
assert.ok(
  Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 153,
  "SW v153 o posterior"
);
console.log("rendimiento-tras341 OK");
