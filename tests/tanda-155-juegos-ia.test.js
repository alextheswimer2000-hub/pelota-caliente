// Tanda tras PR #155: juegos/comunidad/agente IA.
// Ejecutar: node tests/tanda-155-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA backend: baloncesto sin agenda/directo/tabla de fútbol
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("const isBasketQuestion"), "detección baloncesto");
assert.ok(fn.includes("if (isBasketQuestion(question) || !isLiveQuestion(question)) return \"\";"), "directo fútbol fuera en baloncesto");
assert.ok(fn.includes("if (isBasketQuestion(question) || !standings.length) return \"\";"), "tabla LaLiga fuera en ACB/NBA/Euroliga");
assert.ok(fn.includes("if (isBasketQuestion(question)) return \"\";"), "agenda fútbol fuera en baloncesto");
assert.ok(fn.includes("BALONCESTO: de NBA, Liga ACB y Euroliga el contexto solo trae NOTICIAS"), "guardia explícita");
assert.ok(fn.includes("!basket && (isLiveQuestion(question)"), "sin SportAPI en baloncesto");
assert.ok(fn.includes('page + "|" + section + "|"'), "caché separada por apartado");
assert.ok(fn.includes('["nba", "acb", "euroliga", "baloncesto"].includes(w) ? 6'), "euroliga/baloncesto pesan en contexto");

// Cliente: chips de baloncesto sin directo de fútbol + section enviada
const agente = read("agente-ia.js");
assert.ok(agente.includes("¿Qué noticias de baloncesto hay hoy?"), "chip baloncesto honesto");
assert.ok(agente.includes('section: (location.hash || "").replace("#", "")'), "apartado al backend");
const basketChips = agente.split('"basket-arena.html"')[1].split("]")[0];
assert.ok(!basketChips.includes("en directo"), "Basket Arena sin chip de directo fútbol");

// Ruleta/check-in y visitas: cambio de día sin recargar
const rewards = read("community-rewards.js");
assert.ok(rewards.includes("function dayRollover()"), "ruleta nuevo día");
assert.ok(rewards.includes("claimDay!==today"), "rollover por día Madrid");
const visitas = read("visitas.js");
assert.ok(visitas.includes("paintedDay !== madridToday()"), "visitas nuevo día");
assert.ok(visitas.includes("if (running) return;"), "visitas sin doble petición");

// Porra: ranking vacío no deja resumen viejo
assert.ok(read("porra.html").includes('sum.textContent="";box.innerHTML'), "resumen limpio sin ranking");

assert.ok(fn.includes("const basketDataIntent = basket &&"), "baloncesto datos sin modelo");
assert.ok(fn.includes("no te invento ningún resultado"), "respuesta determinista honesta");

// SW versionado tras tocar precacheados
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 43, "SW v43 o posterior");
console.log("tanda-155-juegos-ia OK");
