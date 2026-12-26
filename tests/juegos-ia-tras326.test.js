/* Juegos/IA tras #326: probado en vivo v53, la IA inventaba el
   himno del Sevilla y respondia de memoria ciudad deportiva y
   equipo filial, datos que el contexto no trae.
   Ejecutar: node tests/juegos-ia-tras326.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const agente = fs.readFileSync(path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");
for (const p of ["himno de", "como se llama el himno", "mascota de",
  "ciudad deportiva", "donde entrena", "equipo filial", "filial de"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes("himno, mascota, ciudad deportiva ni equipo filial"),
  "la respuesta sin dato nombra lo nuevo");
console.log("juegos-ia-tras326.test.js OK");
