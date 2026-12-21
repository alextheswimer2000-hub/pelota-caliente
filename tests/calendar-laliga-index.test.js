// La deduplicación de LaLiga acota la búsqueda por fecha sin cambiar la ventana.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const js = fs.readFileSync(path.join(root, "calendario.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(js, /pdLaLiga=base\.filter\(m=>m\.codigo_competicion==="PD"&&Number\.isFinite\(dateOf\(m\)\.getTime\(\)\)\)/, "El índice incluye solo fechas válidas de LaLiga");
assert.match(js, /\.map\(\(match,order\)=>\(\{match,order,time:dateOf\(match\)\.getTime\(\)\}\)\)/, "El índice conserva el orden original");
assert.match(js, /entry\.order<pdOrder/, "Se conserva el primer duplicado según el orden original");
assert.match(js, /\.sort\(\(a,b\)=>a\.time-b\.time\)/, "El índice queda ordenado por fecha");
assert.match(js, /const lowerBoundCalDate=/, "La búsqueda usa límite binario");
assert.match(js, /time-limit[\s\S]*?pdLaLiga\[index\]\.time<=time\+limit/, "La búsqueda conserva la ventana temporal");
assert.doesNotMatch(js, /pdLaLiga\.find\(/, "No se vuelve a recorrer todo LaLiga por cada partido español");
assert.match(js, /calTokensCache/, "Los nombres de equipos se normalizan una sola vez por nombre");
const version = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(version >= 133, "La PWA renueva caché");
console.log("calendar-laliga-index.test.js OK");
