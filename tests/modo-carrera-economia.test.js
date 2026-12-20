const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const start = html.indexOf("// === MODO CARRERA: ECONOMÍA");
const end = html.indexOf("// === FIN MODO CARRERA ECONOMÍA");
assert.notEqual(start, -1); assert.notEqual(end, -1);
const ctx = { console };
vm.runInNewContext(html.slice(start, end) + `
this.estimatedWeeklyWage=estimatedWeeklyWage;this.effectiveWeeklyWage=effectiveWeeklyWage;
this.squadWeeklyWages=squadWeeklyWages;this.weeklyEconomy=weeklyEconomy;
this.isPlayerInjured=isPlayerInjured;this.injuryWeeksRemaining=injuryWeeksRemaining;
this.rollInjury=rollInjury;this.advanceInjuryRecovery=advanceInjuryRecovery;
this.tacticModifiers=tacticModifiers;this.liveSnapshotPayload=liveSnapshotPayload;
this.validateLiveSnapshot=validateLiveSnapshot;`, ctx);

test("salario estimado crece con la media y respeta el contrato guardado", () => {
  const joven = ctx.estimatedWeeklyWage({ current_overall: 65, age: 20 });
  const titular = ctx.estimatedWeeklyWage({ current_overall: 78, age: 27 });
  const estrella = ctx.estimatedWeeklyWage({ current_overall: 88, age: 28 });
  assert.ok(joven < titular && titular < estrella);
  assert.ok(titular > 3000 && titular < 15000, `titular=${titular}`);
  assert.equal(ctx.effectiveWeeklyWage({ weekly_wage: 12345, current_overall: 60 }), 12345);
  assert.equal(ctx.effectiveWeeklyWage({ weekly_wage: 0, current_overall: 78, age: 27 }), titular);
});

test("economía semanal: salarios de toda la plantilla, ingresos y mantenimiento", () => {
  const players = Array.from({ length: 25 }, (_, i) => ({
    id: i, club_id: "user", current_overall: 75, age: 26, weekly_wage: 0 }));
  players.push({ id: 99, club_id: "otro", current_overall: 90, age: 26, weekly_wage: 99999 });
  const eco = ctx.weeklyEconomy({ slug: "laliga", players, clubId: "user",
    infrastructure: { stadium: 2, scouting: 1, medical: 1 } });
  assert.equal(eco.wages, ctx.squadWeeklyWages(players, "user"));
  assert.equal(eco.commercial, 140000 + 24000 + 5000);
  assert.equal(eco.maintenance, 4 * 2000);
  assert.equal(eco.net, eco.commercial - eco.wages - eco.maintenance);
  // Una plantilla de LaLiga no debe arruinar al club en una temporada.
  assert.ok(eco.net > -60000, `net=${eco.net}`);
});

test("lesión: probabilidad, duración y centro médico", () => {
  const fit = { injury_status: "fit", fitness: 95, age: 25 };
  assert.equal(ctx.rollInjury(fit, { minutes: 90, random: () => 0.99 }), null);
  const rolls = [0, 0.9, 0.5];
  const grave = ctx.rollInjury(fit, { minutes: 90, random: () => rolls.shift() });
  assert.ok(grave.weeks >= 4 && grave.type.length > 0);
  const rolls2 = [0, 0.9, 0.5];
  const conMedico = ctx.rollInjury(fit, { minutes: 90, medicalLevel: 5, random: () => rolls2.shift() });
  assert.ok(conMedico.weeks < grave.weeks);
  assert.equal(ctx.rollInjury({ injury_status: "injured" }, { random: () => 0 }), null);
  assert.equal(ctx.rollInjury(fit, { minutes: 0, random: () => 0 }), null);
});

test("recuperación semanal hasta el alta", () => {
  const p = { injury_status: "injured", fitness: 45, development: { injury: { type: "Rotura", weeksLeft: 2 } } };
  assert.equal(ctx.injuryWeeksRemaining(p), 2);
  const semana1 = ctx.advanceInjuryRecovery(p, 0);
  assert.equal(semana1.recovered, false); assert.equal(semana1.weeksLeft, 1);
  p.development.injury.weeksLeft = 1;
  const alta = ctx.advanceInjuryRecovery(p, 3);
  assert.equal(alta.recovered, true);
  assert.ok(alta.fitness >= 80);
  assert.equal(ctx.injuryWeeksRemaining({ injury_status: "fit" }), 0);
});

test("tácticas: cada palanca mueve ataque, concesión, desgaste o riesgo", () => {
  const base = ctx.tacticModifiers({});
  const ofensiva = ctx.tacticModifiers({ mentality: "attacking", pressing: "high", defensive_line: "high", build_up: "direct", formation: "3-4-3" });
  const defensiva = ctx.tacticModifiers({ mentality: "very_defensive", pressing: "low", defensive_line: "low", build_up: "short", formation: "5-3-2" });
  assert.ok(ofensiva.attack > base.attack && ofensiva.concede > base.concede);
  assert.ok(defensiva.attack < base.attack && defensiva.concede < base.concede);
  assert.ok(ofensiva.drain > 1 && defensiva.drain < 1);
  assert.ok(ofensiva.injuryRisk > 1 && defensiva.injuryRisk < 1);
  for (const m of [ofensiva, defensiva]) {
    assert.ok(m.attack >= 0.6 && m.attack <= 1.5 && m.concede >= 0.6 && m.concede <= 1.5);
  }
});

test("snapshot en vivo: payload completo y validación estricta", () => {
  const match = { fixture: { id: "f1" }, minute: 63, homeGoals: 2, awayGoals: 1,
    events: [{ type: "goal", minute: 20 }], substitutions: [{ minute: 55 }],
    decisions: [{ selected_option: "attack" }], momentum: 0.24, pending: null,
    rostersByClub: new Map([["h", [{ id: "p1" }]], ["a", [{ id: "p2" }]]]),
    staminaByPlayer: new Map([["p1", 71]]), playerMinutes: new Map([["p1", 63]]) };
  const snap = ctx.liveSnapshotPayload(match, "save1");
  assert.equal(snap.version, 2);
  assert.equal(JSON.stringify(snap.rosterIds), JSON.stringify({ h: ["p1"], a: ["p2"] }));
  const fixture = { id: "f1", status: "scheduled" };
  const restored = ctx.validateLiveSnapshot(snap, "save1", fixture);
  assert.ok(restored && restored.minute === snap.minute && restored.homeGoals === snap.homeGoals,
    "snapshot valido se restaura saneado");
  assert.equal(ctx.validateLiveSnapshot(snap, "otra", fixture), null);
  assert.equal(ctx.validateLiveSnapshot(snap, "save1", { id: "f1", status: "finished" }), null);
  assert.equal(ctx.validateLiveSnapshot({ ...snap, minute: 90 }, "save1", fixture), null);
  assert.equal(ctx.validateLiveSnapshot({ ...snap, version: 1 }, "save1", fixture), null);
  assert.equal(ctx.validateLiveSnapshot(snap, "save1", fixture, snap.savedAt + 8 * 86400000), null);
  assert.equal(ctx.liveSnapshotPayload({ ...match, finished: true }, "save1"), null);
});
