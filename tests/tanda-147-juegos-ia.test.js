// Tanda tras PR #146: IA de baloncesto (chips y contexto NBA/ACB) y
// rankings de juegos solo cuando se ven.
// Ejecutar: node tests/tanda-147-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA cliente: chips de baloncesto en su apartado y en Basket Arena
const agente = read("agente-ia.js");
assert.ok(agente.includes('"#acb", "#nba", "#euroliga", "#baloncesto"'), "chips según apartado");
assert.ok(agente.includes("¿Qué noticias hay de la Liga ACB?"), "chip ACB");
assert.ok(agente.includes("¿Qué noticias hay de la NBA?"), "chip NBA");
assert.ok(agente.includes("Pregunta de fútbol o baloncesto"), "placeholder deporte");
assert.ok(!agente.includes('placeholder="Pregunta de fútbol…"'), "sin placeholder solo fútbol");

// Agente IA backend: noticias con competición en contexto y siglas
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes('"noticias.json"'), "noticias en el contexto IA");
assert.ok(fn.includes('name === "noticias.json"'), "titulares sin enlace Google");
assert.ok(fn.includes('["nba", "acb", "euroliga", "baloncesto"]'), "siglas NBA/ACB puntúan");
assert.ok(fn.includes("baloncesto (NBA, Liga ACB y Euroliga)"), "prompt baloncesto");
assert.ok(fn.includes('["nba", "acb", "euroliga", "baloncesto"].includes(w) ? 6 : 2'), "siglas con peso en contexto");
assert.ok(!fn.includes("redirige amablemente al fútbol.\""), "sin redirigir solo a fútbol");

// Juegos: rankings al hacerse visibles, refresco manual intacto
const juegos = read("juegos.html");
assert.ok(juegos.includes("function loadRankingWhenVisible"), "carga por visibilidad");
assert.ok(juegos.includes("loadRankingWhenVisible('leaderboard'"), "ranking Basket diferido");
assert.ok(juegos.includes("loadRankingWhenVisible('communityLeaderboard'"), "ranking comunidad diferido");
assert.ok(!/\nloadLeaderboard\(30\);\n/.test(juegos), "sin RPC Basket al entrar");
assert.ok(!/\nloadCommunityLeaderboard\(\);\n/.test(juegos), "sin RPC comunidad al entrar");
assert.ok(juegos.includes("leaderStarted=true;loadLeaderboard(activeLeader)"), "refresco manual Basket");
assert.ok(juegos.includes("if(!communityStarted)return;"), "puntos no piden ranking oculto");

// SW: agente-ia.js precacheado, toca subir versión
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 39, "SW v39 o posterior");
console.log("tanda-147-juegos-ia OK");
