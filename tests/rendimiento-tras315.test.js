/* Rendimiento/PWA tras #315 (SW v143):
   - icon-192/512.png eran texto base64 en produccion y el manifest
     y el apple-touch-icon apuntaban a ellos: no eran PNG validos.
     La integracion de GitHub no puede subir binarios ni workflows
     (403 al crear el arbol con .github/workflows), asi que manifest,
     apple-touch-icon y precache vuelven al SVG valido y el precache
     deja de bajar 189 KB de texto roto. El PNG real queda pendiente
     de subida manual; aqui se verifica que el base64 del repo, al
     decodificarse, si es un PNG de su tamano para esa subida.
   - Paneles largos de estadisticas-jugadores, equipo y juegos con
     content-visibility en movil, como calendario/equipos en v142.
   Ejecutar: node tests/rendimiento-tras315.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = (n) => fs.readFileSync(path.join(__dirname, "..", n), "utf8");

for (const [nombre, lado] of [["icon-192.png", 192], ["icon-512.png", 512]]) {
  let datos = fs.readFileSync(path.join(__dirname, "..", nombre));
  if (!datos.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    datos = Buffer.from(datos.toString("utf8").replace(/\s+/g, ""), "base64");
  }
  assert.ok(datos.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    nombre + " es PNG (binario o base64 decodificable)");
  assert.strictEqual(datos.readUInt32BE(16), lado, nombre + " ancho");
  assert.strictEqual(datos.readUInt32BE(20), lado, nombre + " alto");
}
const manifest = JSON.parse(read("manifest.json"));
assert.ok(manifest.icons.every((i) => i.src.endsWith(".svg")),
  "manifest solo SVG valido, sin PNG roto");
assert.ok((manifest.shortcuts || []).every((s) =>
  (s.icons || []).every((i) => i.src.endsWith(".svg"))),
  "shortcuts sin PNG roto");

for (const [css, sel] of [
  ["estadisticas-jugadores.css", ".panel,.round-panel,.club-panel,.compare{content-visibility:auto"],
  ["equipo.css", ".match-card,.history-panel,.stadium-card{content-visibility:auto"],
  ["juegos.css", ".panel{content-visibility:auto"],
]) assert.ok(read(css).includes(sel), css + " content-visibility movil");

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 143,
  "SW v143 o posterior");
for (const pieza of ["./icon.svg", "./icon-maskable.svg", "./estadisticas-jugadores.css", "./juegos.css"])
  assert.ok(sw.includes('"' + pieza + '"'), pieza + " precacheado/protegido");
assert.ok(!sw.includes('"./icon-192.png"') && !sw.includes('"./icon-512.png"'),
  "precache sin PNG roto (texto base64)");

console.log("rendimiento-tras315.test.js OK");
