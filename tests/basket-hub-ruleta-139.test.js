// Basket Arena + hub/ruleta (tanda 139): bugs reales corregidos.
// 1) Un tap accidental en la pista disparaba un tiro registrado en servidor.
// 2) El arrastre solo empezaba en la franja inferior de la pista.
// 3) Las pestañas de clasificación/semanal/mensual/duelos no tenían token:
//    una respuesta lenta pisaba la pestaña recién elegida, y el observer
//    inicial recargaba fácil/30 (o temporada) tras elegir otra pestaña.
// 4) Cambiar modo/dificultad mientras la partida arrancaba desincronizaba
//    las pestañas de lo que el servidor había creado.
// 5) La clasificación del hub mezclaba fácil/medio/difícil (vista sin
//    dificultad): ahora usa la misma RPC por dificultad que Basket Arena.
// 6) Sin timeout, un Supabase colgado dejaba "Cargando…" para siempre.
// 7) La ruleta decía GIRAR antes de conocer la sesión y el clic no hacía nada.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("Math.hypot(p.x-drag.startX,p.y-drag.startY)<26"),
  "tap corto cancela el tiro, no lo registra");
assert.ok(!basket.includes("if(p.y>startY-170)"), "arrastre desde cualquier punto de la pista");
for (const token of ["leaderToken", "weeklyToken", "monthlyToken", "duelLeaderToken"]) {
  assert.ok(basket.includes(`token!==${token}`), `${token} descarta respuestas viejas`);
}
assert.ok(basket.includes("initialLeaderboardLoaded=true;const token=++leaderToken"),
  "elegir pestaña marca la clasificación como cargada (observer no pisa)");
assert.ok(basket.includes("initialDuelLeaderboardLoaded=true;const token=++duelLeaderToken"),
  "elegir periodo marca duelos como cargados (observer no pisa)");
assert.ok(basket.includes("if(running||starting||finishBusy)return;mode="),
  "modo bloqueado mientras arranca/guarda");
assert.ok(basket.includes("if(running||starting||finishBusy||b.disabled)return;difficulty="),
  "dificultad bloqueada mientras arranca/guarda");
// Anti-trampas intacto: el tiro se sigue registrando en servidor al soltar.
assert.ok(basket.includes("registerShotOnServer(shots,false)"), "registro de tiro en servidor intacto");
assert.ok(basket.includes("basketball_finish_run"), "cierre de partida en servidor intacto");

const juegos = read("juegos.html");
assert.ok(juegos.includes("data-leader-diff=\"easy\""), "hub con pestañas de dificultad");
assert.ok(juegos.includes("db.rpc('basketball_leaderboard_progress',{p_difficulty:activeLeaderDiff"),
  "hub usa RPC por dificultad, no la vista mezclada");
assert.ok(!juegos.includes("from('basketball_leaderboard')"), "hub ya no mezcla dificultades");
assert.ok(juegos.includes("function withTimeout("), "timeout en clasificaciones del hub");
assert.ok(juegos.includes("withTimeout(db.rpc('community_points_leaderboard'))"),
  "ranking comunidad con timeout");
assert.ok(juegos.includes("publicName(r.player_name)"), "hub pinta username, nunca correo");

const rewards = read("community-rewards.js");
assert.ok(rewards.includes('if(!sessionKnown){button.disabled=true;button.textContent="CARGANDO TU RULETA…"'),
  "ruleta en carga hasta conocer la sesión");
assert.ok(rewards.includes("spin_community_daily_roulette"), "premio sigue decidiéndolo el servidor");

assert.ok(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 35, "SW v35 o posterior");
console.log("basket-hub-ruleta-139.test.js OK");
