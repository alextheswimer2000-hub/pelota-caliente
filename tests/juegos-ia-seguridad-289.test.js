// Juegos/IA/seguridad tras PR #268 (agente v44): locks Basket,
// enlaces desnudos en chat, entrenamiento Carrera acotado y guardia
// IA de entrenador/tecnico/campeon actual (en vivo: "quien dirige
// al Real Madrid" respondia Jose Mourinho de memoria).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const mig = fs.readFileSync(path.join(root,
  "supabase/migrations/20261221020000_juegos_ia_seguridad_289.sql"), "utf8");
const agente = fs.readFileSync(path.join(root,
  "supabase/functions/agente-ia/index.ts"), "utf8");
const carrera = fs.readFileSync(path.join(root,
  "carrera-musica-entrenamiento.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

// Basket: retos serializados por pareja y torneos por creador, sin
// indice unico que rompa las semifinales de torneo.
assert.ok(mig.includes("'basketball_duel_challenge:'"));
assert.ok(mig.includes("'basketball_friend_tournament:'"));
assert.ok(mig.includes("pg_advisory_xact_lock"));
assert.ok(!/create unique index[^;]*basketball_duel_challenges/i.test(mig));

// Chat: dominios desnudos cuentan como enlace, URL sin doble conteo.
assert.ok(mig.includes("bit.ly"));
assert.ok(mig.includes("[a-z0-9][a-z0-9-]*\\.(com|es|net|org|io|ly|me|gg"));
assert.ok(mig.includes("https?://[^[:space:]]+"));
assert.ok(mig.includes("link_count > 3"));

// Carrera: trainingWeeksApplied recortado en servidor y cliente.
assert.ok(mig.includes("order by ord desc limit 60"));
assert.ok(mig.includes("least(100000"));
assert.ok(carrera.includes("trainingWeeksApplied||[]).slice(-59)"));

// Agente IA: entrenador/tecnico/campeon actual sin dato -> no inventa.
for (const p of ["quien dirige", "tecnico (de|del)",
  "seleccionador (de|del)", "actual campeon", "campeon vigente",
  "goleador historico", "donde nacio", "en que posicion juega",
  "quien gano (la|el) (champions", "donde puedo ver"]) {
  assert.ok(agente.includes(p), `falta guardia IA: ${p}`);
}
// La agenda legitima no se bloquea: "quien gano el partido" y
// "en que posicion va el Celta" siguen yendo al contexto.
assert.ok(!agente.includes("quien gano el partido"));

assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 106, "SW v106 o posterior");

console.log("juegos-ia-seguridad-289 ok");
