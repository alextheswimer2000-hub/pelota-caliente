// Juegos/IA/seguridad tras PR #289: guardia IA forma sustantiva
// ("Goles de Mbappe" invento cifra en vivo), lock Basket amistad y
// Fantasy owner_id/invite_code fuera de grants de columna.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const mig = fs.readFileSync(path.join(root,
  "supabase/migrations/20261221160000_juegos_ia_seguridad_tras_289.sql"), "utf8");
const agente = fs.readFileSync(path.join(root,
  "supabase/functions/agente-ia/index.ts"), "utf8");
const fantasy = fs.readFileSync(path.join(root, "fantasy.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

// Basket: emisor serializado antes del tope de 20 pendientes.
assert.ok(mig.includes("'basketball_friend_request:'"));
assert.ok(mig.indexOf("pg_advisory_xact_lock") <
  mig.indexOf(">= 20"));

// Fantasy: RPC de mis ligas sin owner_id y columnas revocadas.
assert.ok(mig.includes("function public.fantasy_my_leagues(p_team_id uuid)"));
assert.ok(mig.includes("t.user_id = auth.uid()"));
assert.ok(mig.includes(
  "revoke select on public.fantasy_leagues from authenticated;"));
assert.ok(mig.includes(
  "grant select (id, competition_slug, name, is_public, created_at)"));
assert.ok(!/select l\.id[^;]*owner_id/.test(mig));
assert.ok(fantasy.includes('db.rpc("fantasy_my_leagues"'));
assert.ok(!fantasy.includes("league:fantasy_leagues("));

// Agente IA: la guardia nueva caza la forma sustantiva y el equipo
// actual sin "ahora", sin tapar agenda ni resumen de jornada.
const guard = /\b(goles|asistencias|tarjetas|minutos) de (?!(la|el|los|las|un|una|hoy|ayer|silencio|cabeza)\b)/;
const donde = /\bdonde juega (?!(el|la|los|las|hoy|manana|esta|este)\b)/;
assert.ok(agente.includes("(goles|asistencias|tarjetas|minutos) de"));
assert.ok(agente.includes("donde juega (?!"));
for (const q of ["goles de mbappe esta temporada",
  "asistencias de lamine yamal", "tarjetas de rudiger",
  "minutos de pedri"]) assert.ok(guard.test(q), q);
for (const q of ["goles de la jornada", "goles del partido",
  "minutos de silencio", "goles de cabeza de ramos"]) {
  // "goles del partido" no casa: "del" no es "de " + nombre.
  assert.ok(!guard.test(q), q);
}
assert.ok(donde.test("donde juega cancelo"));
assert.ok(!donde.test("donde juega el celta manana"));
assert.ok(!donde.test("donde juega manana el celta"));

assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 107, "SW v107 o posterior");
console.log("juegos-ia-seguridad-tras-289 ok");
