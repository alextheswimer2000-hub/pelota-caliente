// Juegos/IA/seguridad tras PR #263: topes de integridad Carrera,
// nombre "Liga Global" reservado amplio y guardia IA de equipo
// actual / campeones pasados (Cancelo salia en el Manchester City).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const mig = fs.readFileSync(path.join(root,
  "supabase/migrations/20261220130000_juegos_ia_seguridad_263.sql"), "utf8");
const agente = fs.readFileSync(path.join(root,
  "supabase/functions/agente-ia/index.ts"), "utf8");

// Carrera: contadores, marcadores, descuento e importes acotados.
for (const c of ["career_save_clubs_counters_263_cap",
  "career_save_fixtures_scores_263_cap",
  "career_save_match_events_stoppage_263_cap",
  "career_save_players_money_263_cap",
  "career_save_transfer_offers_money_263_cap"]) {
  assert.ok(mig.includes(c), `falta constraint ${c}`);
}
assert.ok(mig.includes("played between 0 and 100000"));
assert.ok(mig.includes("home_score between 0 and 30"));
assert.ok(mig.includes("stoppage_minute between 0 and 30"));

// Fantasy: reservado todo "liga global...", no solo el nombre exacto.
assert.ok(mig.includes("lower(v_name) like 'liga global%'"));
assert.ok(!mig.includes("like 'liga global pelota caliente%'"));
assert.ok(mig.includes("security definer"));
assert.ok(mig.includes("set search_path = ''"));
assert.ok(mig.includes(
  "revoke all on function public.create_fantasy_league(uuid, text, boolean) from public, anon"));
assert.ok(mig.includes(
  "grant execute on function public.create_fantasy_league(uuid, text, boolean) to authenticated"));

// Agente IA: equipo actual y campeones pasados sin dato -> no inventa.
for (const p of ["donde juega ahora", "en que club juega",
  "para que equipo juega", "de que equipo es", "jugador mas caro",
  "fichaje mas caro", "ultimo campeon de", "quien gano"]) {
  assert.ok(agente.includes(p), `falta guardia IA: ${p}`);
}
assert.ok(agente.includes("equipo actual de un jugador"));
// La agenda legitima ("donde juega el Celta este finde") no se bloquea:
// solo la forma con "ahora/actualmente".
assert.ok(!agente.includes("|donde juega|"));

console.log("juegos-ia-seguridad-263 ok");
