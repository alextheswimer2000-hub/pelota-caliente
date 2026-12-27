/* Juegos/IA tras #342: sondeo en vivo v55 de temas nuevos
   (abonados, audiencia TV, marca de balon, vicepresidente,
   segundo entrenador) sin invenciones, pero sin guardia
   determinista: el contexto tampoco trae esos datos y quedan
   cubiertos como el resto de la familia sin dato.
   Ejecutar: node tests/juegos-ia-tras342.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const agente = fs.readFileSync(path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");
for (const p of ["cuantos abonados", "numero de abonados",
  "audiencia (de|del|tuvo)", "espectadores por television",
  "marca de balon", "balon oficial", "vicepresidente",
  "segundo entrenador", "jefe de prensa", "director de cantera",
  "jefe de scouting", "ojeador de", "nutricionista",
  "psicologo del", "delegado del equipo"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes("numero de abonados, audiencia de television, marca del balon oficial"),
  "la respuesta sin dato nombra lo nuevo");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(agente), "sin claves");
console.log("juegos-ia-tras342.test.js OK");
