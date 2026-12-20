// Regresiones Fantasy críticos (comprobaciones estáticas, sin red).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = (fs.readFileSync(path.join(root, "fantasy.html"), "utf8")+fs.readFileSync(path.join(root, "fantasy.css"), "utf8")+fs.readFileSync(path.join(root, "fantasy.js"), "utf8"));
const pipeline = fs.readFileSync(path.join(root, "actualizar_fantasy_pitchapi.py"), "utf8");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261219180000_fantasy_criticos.sql"), "utf8");

// Equipo aleatorio y cuenta atrás dentro del closure principal (sin ReferenceError
// por team/db/competition fuera de ámbito): un solo script inline grande los contiene.
const main = fs.readFileSync(path.join(root, "fantasy.js"), "utf8");
assert.ok(main.includes('document.addEventListener("DOMContentLoaded"'));
assert.ok(main.includes("async function pcRandomTeam"), "pcRandomTeam dentro del closure");
assert.ok(main.includes("pcDeadlineTitle"), "cuenta atrás dentro del closure");
assert.strictEqual((html.match(/async function pcRandomTeam/g) || []).length, 1);

// Mercado: cargar más de 10 ofertas y cupo por posición en pipeline y BD.
assert.ok(html.includes('.eq("status","available")'), "consulta de mercado");
assert.ok(/market_listings[\s\S]{0,300}\.limit\(80\)/.test(html), "mercado limit 80");
assert.ok(pipeline.includes('quotas = {"POR": 6, "DEF": 18, "MED": 18, "DEL": 12}'));
assert.ok(migration.includes("fantasy_ensure_market_offers"));

// Jornadas futuras en el pipeline y snapshot provisional en BD.
assert.ok(pipeline.includes("register_future_rounds(slug, upcoming, live)"),
  "pipeline registra jornadas futuras");
assert.ok(pipeline.includes('[(m, "upcoming") for m in upcoming]'),
  "jornadas futuras con estado upcoming");
assert.ok(pipeline.includes("timedelta(days=45)"), "horizonte de jornadas futuras");
assert.ok(migration.includes("fantasy_snapshot_next_round"));

// Alineación parcial persiste (frontend guarda siempre; trigger admite 0..11).
assert.ok(html.includes("async function pcPersistBench(){await saveTeamSettings(true)}"));
assert.ok(migration.includes("if v_count > 11"), "trigger admite alineación parcial");

// Venta de titular sin suplente: puesto libre y puntos sin join a plantilla actual.
assert.ok(migration.includes("new_lineup := new_lineup - starter_key"));
assert.ok(!/join public\.team_players tp\s*\n\s*on tp\.team_id = t\.id/.test(migration),
  "recálculo no depende de team_players");

console.log("fantasy-criticos: OK");
