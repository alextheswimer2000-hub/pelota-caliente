/* Juegos/IA tras #328: probado en vivo v54, la IA inventaba el
   lema del Atletico ("Victoria o Muerte"), el apodo del Celta
   ("Celta Azulgrana") y el significado de su escudo; el contexto
   tampoco trae marca que viste, director deportivo, preparador
   fisico, accionistas, patrocinador de la camiseta, abonos,
   museo/tour ni vida privada de jugadores.
   Ejecutar: node tests/juegos-ia-tras328.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const agente = fs.readFileSync(path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");
for (const p of ["lema de", "lema del", "apodo del", "apodo de la",
  "significado del escudo", "que significa el escudo", "historia del escudo",
  "marca que viste", "quien viste a", "marca de la equipacion",
  "director deportivo", "preparador fisico", "maximo accionista",
  "patrocinador principal", "patrocinador de la camiseta",
  "cuanto cuesta el abono", "precio del abono", "que coche tiene",
  "comida favorita", "padres de", "museo del", "tour del estadio",
  "idolo de infancia"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes("lema o apodo del club, significado del escudo"),
  "la respuesta sin dato nombra lo nuevo");
assert.ok(agente.includes('page !== "fantasy.html" && page !== "modo-carrera.html"'),
  "Fantasy/Carrera exentos de la guardia de datos");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(agente), "sin claves");
console.log("juegos-ia-tras328.test.js OK");
