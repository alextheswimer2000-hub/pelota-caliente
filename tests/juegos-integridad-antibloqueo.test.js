// Juegos tras PR #244: duelos/torneos sin bloqueo, anti-spam y Carrera.
// Ejecutar: node tests/juegos-integridad-antibloqueo.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const mig = read("supabase/migrations/20261220090000_juegos_integridad_antibloqueo.sql");

// Basket: cierre por incomparecencia y avance de torneo al rechazar/caducar.
assert.ok(mig.includes("basketball_duel_claim_timeout"), "RPC de cierre por timeout");
assert.ok(mig.includes("duration_seconds + 600"), "gracia de 10 minutos tras el duelo");
assert.ok(mig.includes("private.basketball_finalize_duel"), "cierre ELO unico reutilizado");
assert.ok(mig.includes("private.basketball_tournament_forfeit_match"), "avance de torneo por forfeit");
assert.ok(mig.includes("'expired', true"), "caducidad devuelta sin revertir el update");
assert.ok(!mig.includes("raise exception 'Este reto ha caducado"),
  "la caducidad ya no se revierte con excepcion");

// Privacidad: el submit no devuelve el UUID del rival y el hub no ensena
// el marcador rival antes de enviar el propio; hubs con limite.
assert.ok(mig.includes("'winner_is_me'"), "submit devuelve winner_is_me");
assert.ok(!/'winner_id', v_winner/.test(mig.split("basketball_duel_submit_result")[1] || ""),
  "submit sin winner_id");
assert.ok(mig.includes("mine.score is not null"), "marcador rival oculto hasta enviar el propio");
assert.ok(mig.includes("limit 50"), "hub de duelos/salas con limite");
assert.ok(mig.includes("limit 20"), "torneos con limite");

// Anti-spam Basket/Fantasy.
assert.ok(mig.includes("20 solicitudes pendientes"), "tope de solicitudes de amistad");
assert.ok(mig.includes("10 retos pendientes"), "tope de retos pendientes");
assert.ok(mig.includes("3 torneos en curso"), "tope de torneos en curso");
assert.ok(mig.includes("between 3 and 40"), "nombre de liga Fantasy acotado en servidor");
assert.ok(mig.includes("10 ligas en esta competición"), "tope de ligas Fantasy");
assert.ok(mig.includes("100 equipos"), "tope de miembros por liga");

// Carrera: entrenamiento atado a la semana de la partida y tope de partidas.
assert.ok(mig.includes("date_trunc('week', v_save.game_date"), "semana derivada de game_date");
assert.ok(mig.includes("p_progress_gain > 4"), "progreso semanal maximo del cliente");
assert.ok(mig.includes("v_current_fitness + 14"), "fitness semanal acotado");
assert.ok(mig.includes("career_saves_cap_before_insert"), "tope de partidas guardadas");
assert.ok(mig.includes("set search_path to ''"), "search_path vacio en funciones de Carrera");

// Cliente Basket: usa winner_is_me y ofrece cerrar el duelo colgado.
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("duelData.winner_is_me"), "cliente usa winner_is_me");
assert.ok(!basket.includes("winner_id===user"), "cliente sin comparar winner_id");
assert.ok(basket.includes("basketball_duel_claim_timeout"), "cliente llama al cierre por timeout");
assert.ok(basket.includes("data-duel-timeout"), "boton de cierre por incomparecencia");
assert.ok(basket.includes("data?.expired"), "cliente avisa si el reto caduco");

console.log("juegos-integridad-antibloqueo OK");
