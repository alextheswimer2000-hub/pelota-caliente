// Pulido juegos/comunidad (tras PR #120): solo cliente, sin tocar RPC ni BD.
// - Hub con acceso rápido, medallas, fila propia (username) y reintento.
// - Porra con progreso, cambios sin guardar, reintentos y reto a amigos.
// - Fantasy/Basket destacan tu puesto; premios y puntos siguen en servidor.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const juegos = read("juegos.html");
assert.ok(juegos.includes('class="quick-jumps"'), "acceso rápido a cada juego");
assert.ok(juegos.includes('id="ruleta"'), "ancla directa a la ruleta");
assert.ok(juegos.includes("pelota:identidad"), "fila propia desde la identidad pública");
assert.ok(juegos.includes("leaderRetry"), "reintento si falla la clasificación");
assert.ok(juegos.includes("publicName(r.player_name)"), "clasificación sin correos");
assert.ok(!juegos.includes("spin_community_daily_roulette"), "la ruleta sigue en community-rewards.js");

const porra = read("porra.html");
assert.ok(porra.includes("paintProgress"), "progreso de pronósticos");
assert.ok(porra.includes("Cambios sin guardar"), "aviso de cambios sin guardar");
assert.ok(porra.includes("matchesRetry") && porra.includes("rankingRetry"), "reintentos en porra");
assert.ok(porra.includes("navigator.share"), "reto a amigos compartible");
assert.ok(porra.includes('db.rpc("porra_submit"'), "el servidor valida el pronóstico");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("TU EQUIPO"), "tu equipo destacado en la clasificación");
assert.ok(fantasy.includes("standings-summary"), "resumen de tu puesto y distancia al líder");
assert.ok(fantasy.includes("Retar amigos"), "invitación a liga privada compartible");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("medals"), "medallas en la clasificación de Basket");
assert.ok(basket.includes("basketball_finish_run"), "el servidor sigue validando la partida");

console.log("juegos-comunidad-hub: ok");
