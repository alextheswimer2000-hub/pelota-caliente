/* Juegos/IA tras #346: sondeo en vivo v56 de temas nuevos
   (precio camiseta, empleados del club, utillero, desayuno
   de un jugador) sin invenciones y agenda real respondiendo;
   guardia determinista para que no dependa del modelo.
   Ejecutar: node tests/juegos-ia-tras346.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const agente = fs.readFileSync(path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");
for (const p of ["precio de la camiseta", "cuanto cuesta la camiseta",
  "cuantos empleados", "numero de empleados", "utillero",
  "que desayuna", "dieta de"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes("precio de la camiseta, numero de empleados, utillero ni dieta"),
  "la respuesta sin dato nombra lo nuevo");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(agente), "sin claves");
console.log("juegos-ia-tras346.test.js OK");
