// Basket Arena y ruleta diaria: regresiones reportadas el 2026-12-19.
// 1) drawCourt usaba palette.accent sin que palette existiera en su ámbito:
//    el pintado petaba, el bucle no se reprogramaba y finishGame moría
//    antes de guardar el resultado (partida creada, 1 tiro, sin cierre).
// 2) juegos.html conservaba el script del antiguo basket incrustado, que
//    buscaba #court/#start/#login ya inexistentes y petaba al cargar.
// 3) La ruleta no tenía flecha ni paraba en el segmento del premio.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// --- Basket Arena ---
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
const drawCourt = basket.slice(
  basket.indexOf("function drawCourt"),
  basket.indexOf("let streakPopTimer")
);
assert.ok(drawCourt.length > 1000, "drawCourt localizada");
assert.ok(!drawCourt.includes("palette."), "drawCourt no usa palette sin definir");
assert.ok(drawCourt.includes("const courtAccent="), "drawCourt define courtAccent");
assert.strictEqual(
  (drawCourt.match(/courtAccent/g) || []).length,
  3,
  "courtAccent definido y usado en sombra y aro"
);
// Un error de pintado no puede parar el bucle ni bloquear el guardado.
assert.ok(basket.includes("try{drawCourt(ts);}catch"), "tick reprograma aunque falle el pintado");
assert.ok(
  basket.includes("error al pintar el final"),
  "finishGame guarda aunque falle el pintado final"
);

// --- Juegos: ningún getElementById apunta a un id inexistente ---
const juegos = read("juegos.html");
const ids = new Set([...juegos.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
for (const m of juegos.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
  assert.ok(ids.has(m[1]), `juegos.html: #${m[1]} existe en el HTML`);
}
assert.ok(!juegos.includes("basketball_start_run"), "sin el basket incrustado antiguo");
assert.ok(juegos.includes("let activeLeader=30"), "clasificación Basket: 30 s por defecto");
assert.ok(juegos.includes("loadRankingWhenVisible('leaderboard'"), "la clasificación de Juegos carga al verse");

// --- Ruleta: flecha, etiquetas y parada en el premio del servidor ---
assert.ok(juegos.includes('class="community-wheel-pointer"'), "flecha visible en Juegos");
for (const prize of [2, 5, 10, 15, 25, 50]) {
  assert.ok(juegos.includes(`<span>${prize}</span>`), `segmento ${prize} etiquetado`);
}
assert.ok(
  juegos.includes("conic-gradient(from -30deg"),
  "segmentos centrados en sus etiquetas (0,60,...,300 grados)"
);
const rewards = read("community-rewards.js");
assert.ok(rewards.includes("const PRIZES=[2,5,10,15,25,50]"), "orden de segmentos");
assert.ok(rewards.includes("community-wheel-pointer"), "la flecha se crea si la página no la trae");
assert.ok(rewards.includes("pointWheelAt(points"), "la rueda para en el premio del servidor");
assert.ok(
  rewards.includes("pointWheelAt(data.roulette_points,false)"),
  "al volver, la flecha sigue marcando el premio de hoy"
);
assert.ok(!rewards.includes('classList.add("is-spinning")'), "sin giro fijo que acabe siempre igual");

// La copia en caché anterior no debe seguir sirviendo el juego roto.
assert.ok(/CACHE_NAME\s*=\s*"pelota-caliente-v\d+"/.test(read("sw.js")), "caché versionada");

console.log("basket-ruleta.test.js OK");
