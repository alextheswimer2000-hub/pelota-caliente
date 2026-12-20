// Regresiones Fantasy porteros/snapshots (comprobaciones estáticas, sin red).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = (fs.readFileSync(path.join(root, "fantasy.html"), "utf8")+fs.readFileSync(path.join(root, "fantasy.css"), "utf8")+fs.readFileSync(path.join(root, "fantasy.js"), "utf8"));
const pipeline = fs.readFileSync(path.join(root, "actualizar_fantasy_pitchapi.py"), "utf8");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261219210000_fantasy_porteros_snapshots.sql"), "utf8");

// Pool por cupo de posición: los porteros no quedan fuera del corte.
assert.ok(pipeline.includes('POOL_QUOTAS = {"POR": 8, "DEF": 20, "MED": 20, "DEL": 16}'));
assert.ok(pipeline.includes("def select_player_pool"));
assert.ok(pipeline.includes("has_keeper_evidence"));

// Jornadas futuras: registro temprano, horizonte 45 días, ventana que no
// mueve el inicio a más tarde (cierre del snapshot no se reabre).
assert.ok(pipeline.includes("register_future_rounds(slug, upcoming, live)"));
assert.ok(pipeline.includes("timedelta(days=45)"));
assert.ok(pipeline.includes("def upsert_round_windows"));
assert.ok(migration.includes("guard_fantasy_round_window"));
assert.ok(migration.includes("fantasy_rounds_guard_window"));

// Rescate de porteros reales sin valor + aleatorio con reintentos.
assert.ok(migration.includes("keeper_evidence"));
assert.ok(migration.includes("zero_keeper_competitions"));
assert.ok(migration.includes("for attempt in 1..25 loop"));
assert.ok(migration.includes("fantasy_ensure_market_offers(null)"));

// Selector de jornadas: por defecto la última finalizada/en directo, no la
// futura más lejana (fantasyRounds viene ordenado desc por starts_at).
assert.ok(html.includes('fantasyRounds.find(r=>r.status==="finished"||r.status==="live")'));

console.log("fantasy-porteros-js: OK");
