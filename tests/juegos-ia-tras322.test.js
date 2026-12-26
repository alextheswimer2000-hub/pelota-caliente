/* Juegos/IA tras #322: guardia IA para nombre de estadio, año de
   fundación con "se creó", cumpleaños y colores de equipación.
   Ejecutar: node tests/juegos-ia-tras322.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = (n) => fs.readFileSync(path.join(__dirname, "..", n), "utf8");
const agente = read("supabase/functions/agente-ia/index.ts");
for (const p of ["como se llama el estadio", "nombre del estadio",
  "donde juega de local", "en que ano se (creo|fundo)",
  "cuando se (creo|fundo)", "cuantos anos cumple",
  "de que color es la (equipacion|camiseta)", "en que estadio juega"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes('page !== "fantasy.html" && page !== "modo-carrera.html"'),
  "Fantasy/Carrera exentos de la guardia de datos");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(agente), "sin claves");
console.log("juegos-ia-tras322.test.js OK");
