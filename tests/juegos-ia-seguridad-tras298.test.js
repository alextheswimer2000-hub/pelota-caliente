// Juegos/IA/seguridad tras PR #298: sondeo en vivo del agente
// ("estadio mas grande de Espana", "cuanta gente cabe en el Camp
// Nou") respondia capacidades de memoria, y el anti-spam del chat
// no contaba dominios desnudos con TLD fuera de su lista corta
// (casino.win, apuestas.live, x.app contaban 0 enlaces).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const agente = read("supabase/functions/agente-ia/index.ts");
for (const patron of ["estadio mas grande", "cuanta gente cabe",
    "cuantos socios", "record de", "jugador con mas partidos",
    "en que ano nacio", "cuanto costo"]) {
  assert.ok(agente.includes(patron), "guardia IA: " + patron);
}
assert.ok(agente.includes("aforo o capacidad de estadios, socios, records historicos"),
  "la respuesta sin dato nombra lo que no trae");
// Noticias y juegos siguen exentos de la guardia.
assert.ok(agente.includes("footballStatsIntent && !basketNewsIntent"));
assert.ok(agente.includes("const footballStatsIntent = !basket && !gameIntent"));

const mig = read("supabase/migrations/20261221220000_chat_antispam_tld.sql");
assert.ok(mig.includes("casino|win|live|app|tv"), "TLD de spam en el chat");
assert.ok(mig.includes("security definer") || mig.includes("SECURITY DEFINER"));
assert.ok(mig.includes("SET search_path TO ''") || mig.includes("set search_path to ''"));
assert.ok(mig.includes("pg_advisory_xact_lock"), "lock por usuario intacto");
assert.ok(mig.includes("Rollback:"), "rollback documentado");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(mig), "sin claves");

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 110, "SW v110 o posterior (invariante, no version exacta caducada)");

console.log("juegos-ia-seguridad-tras298.test.js OK");
