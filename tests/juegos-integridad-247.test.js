// Juegos/IA/seguridad tras PR #246: frenos Fantasy, nombre Basket,
// chat normalizado, topes Carrera, registro y snapshot saneado.
// Ejecutar: node tests/juegos-integridad-247.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const mig = read("supabase/migrations/20261220100000_juegos_integridad_247.sql");

// Fantasy: intentos de codigo, fichajes y tactica en servidor.
assert.ok(mig.includes("fantasy_league_join_attempts"), "registro de intentos de codigo");
assert.ok(mig.includes("v_failed >= 20"), "freno a los 20 codigos fallidos/hora");
assert.ok(mig.includes("'success', false"), "fallo sin excepcion para no revertir el registro");
assert.ok((mig.match(/Demasiados fichajes seguidos/g) || []).length === 2,
  "tope de fichajes en comprar y vender");
assert.ok(mig.includes(">= 60"), "60 movimientos por equipo y hora");
assert.ok(mig.includes("Táctica no válida"), "tactica Fantasy con lista cerrada");

// Basket/chat/Carrera en servidor.
assert.ok(mig.includes("new.player_name := 'Jugador'"), "sin perfil, nombre generico");
assert.ok(!mig.includes("elsif new.player_name"), "sin nombre libre del cliente en records");
assert.ok(mig.includes("regexp_replace") && mig.includes("u200b"),
  "hash de chat normaliza espacios y ancho cero");
assert.ok(mig.includes("career_save_rows_cap('9000', 'save_id')"), "tope jugadores por partida");
assert.ok(mig.includes("referencing new table as new_rows"), "tope por sentencia, no por fila");
assert.ok(mig.includes("profile_favorite_teams_rows_cap"), "tope de favoritos");

// Cliente Fantasy entiende success=false.
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("data?.success===false"), "cliente muestra el freno de codigos");

// Carrera: registro 8+ con reservados y snapshot saneado de verdad.
const carrera = read("modo-carrera.js");
assert.ok(carrera.includes('kind==="signup"?8:6'), "registro Carrera minimo 8, login antiguo 6");
assert.ok(carrera.includes("validateUsername"), "registro Carrera avisa de username reservado");

const start = carrera.indexOf("function validateLiveSnapshot");
const end = carrera.indexOf("// === FIN MODO CARRERA", start);
assert.ok(start > 0 && end > start, "validateLiveSnapshot localizable");
const ctx = {};
vm.runInNewContext(carrera.slice(start, end) + "\nthis.v = validateLiveSnapshot;", ctx);
const fixture = { id: "f1", status: "scheduled" };
const now = 1_800_000_000_000;
const base = {
  version: 2, saveId: "s1", fixtureId: "f1", minute: 55,
  homeGoals: 2, awayGoals: 1, rosterIds: {}, savedAt: now - 1000,
  events: [{ type: "goal", minute: 10, text: "gol" }, null, "basura", { minute: "x", text: 3 }],
  substitutions: [null, { minute: 50 }], decisions: "no",
  stamina: [["p1", 80], ["roto"]], playerMinutes: [["p1", 55], null],
};
const clean = ctx.v(base, "s1", fixture, now);
assert.ok(clean, "snapshot valido se restaura");
assert.strictEqual(clean.events.length, 1, "eventos corruptos fuera");
assert.strictEqual(clean.substitutions.length, 1, "cambios corruptos fuera");
assert.strictEqual(clean.decisions.length, 0, "decisiones no-array a vacio");
assert.strictEqual(clean.stamina.length, 1, "stamina corrupta fuera");
assert.strictEqual(ctx.v({ ...base, savedAt: now + 86400000 }, "s1", fixture, now), null,
  "savedAt futuro no caduca nunca: rechazado");
assert.strictEqual(ctx.v({ ...base, homeGoals: 99 }, "s1", fixture, now).homeGoals, 0,
  "goles imposibles saneados");

// Agente IA: cuerpo acotado antes de parsear.
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("16384") && fn.includes("413"), "cuerpo IA maximo 16 KB con 413");
assert.ok(fn.includes("await req.text()"), "se mide el cuerpo real, no solo la cabecera");

// SW nuevo para que el movil reciba el cliente corregido.
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 93, "SW v93 o posterior");

console.log("juegos-integridad-247 OK");
