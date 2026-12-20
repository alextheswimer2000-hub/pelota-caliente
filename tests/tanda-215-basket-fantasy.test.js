// Tanda tras PR #214: Basket Arena + Fantasy.
// Ejecutar: node tests/tanda-215-basket-fantasy.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

// --- Basket: partida sin tiros no bloquea al jugador ---
const mig = read("supabase/migrations/20261220020000_basket_fantasy_215.sql");
assert.ok(!mig.includes("raise exception 'Partida sin tiros registrados"),
  "finish_run ya no rechaza cero tiros");
assert.ok(mig.includes("p_shots := 0; p_made := 0; p_best_streak := 0;"),
  "cero tiros deriva a cero ignorando lo que reclame el cliente");
assert.ok(mig.includes("if p_shots > 0 then\n    insert into public.basketball_scores"),
  "sin tiros no se inserta marca en clasificaciones");
assert.ok(mig.includes("'shots',p_shots,'made',p_made"), "respuesta con tiros reales");
assert.ok(mig.includes("revoke all on function public.basketball_finish_run(uuid, text, integer, integer, integer) from public, anon"),
  "finish_run sigue sin anon");

// --- Fantasy: snapshots legibles solo por el dueno ---
assert.ok(mig.includes("grant select on table public.fantasy_round_snapshots to authenticated"),
  "snapshots SELECT authenticated");
assert.ok(!/grant (insert|update|delete)[^;]*fantasy_round_snapshots/.test(mig),
  "snapshots sin escritura cliente");
assert.ok(mig.includes("fantasy_round_snapshots_select_own"), "politica snapshots propios");
assert.ok(mig.includes("t.user_id = auth.uid()"), "politica atada al dueno");

// --- Basket cliente: ultimo tiro, deadline, movil, segundo plano ---
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("awaitingLastShot"), "gracia ultimo tiro");
assert.ok(basket.includes("gameTimeNow()>=mode"), "no lanzar tras el deadline");
assert.ok(basket.includes("finishGame(true)"), "cierre forzado al resolver/ocultar");
assert.ok(basket.includes("scrollIntoView({block:'start'"), "al empezar se ve la pista en movil");
assert.ok(basket.includes("Partida terminada sin lanzamientos"), "mensaje cero tiros");
assert.ok(basket.includes("recalcular el reloj"), "reloj recalculado al volver de segundo plano");

// --- Fantasy cliente: desglose desde snapshot ---
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes('from("fantasy_round_snapshots")'), "carga snapshots");
assert.ok(fantasy.includes("Alineación congelada al comenzar la jornada"), "nota snapshot");
assert.ok(fantasy.includes("ENTRA POR SUSTITUCIÓN"), "sustituciones automaticas en desglose");
assert.ok(fantasy.includes("p.is_final"), "solo puntos finales computan");
assert.ok(fantasy.includes("VENDIDO, YA NO COMPUTA"), "vendido no computa como en servidor");
assert.ok(!fantasy.includes("const starters=new Set(Object.values(lineupAssignments"),
  "desglose ya no usa el once actual para jornadas pasadas");

// --- Fantasy cliente: guardado serializado con captura ---
assert.ok(fantasy.includes("teamSettingsSaveChain"), "guardados en serie");
assert.ok(fantasy.includes("teamSettingsSaveSeqByKey"), "pendiente solo lo limpia el ultimo");
assert.ok(fantasy.includes("saveTeamSettingsNow(silent,captured,pendingKey,seq)"),
  "guardado con estado capturado al pulsar");

// --- SW ---
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 71, "SW v71+");

console.log("tanda-215 basket/fantasy OK");
