// Tanda tras PR #123: agente IA con clasificación/directo reales,
// ranking de comunidad en servidor y porra sin fricción.
// Ejecutar: node tests/juegos-agente-comunidad-124.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// --- Agente IA (Edge Function) ---
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("standingsFor(question, site.standings, site.standingsAt)"), "clasificación en el contexto");
assert.ok(fn.includes("CLASIFICACIÓN COMPLETA DE"), "tabla completa de la competición pedida");
assert.ok(fn.includes("liveFor(question, matches, feed)"), "bloque de directo");
assert.ok(fn.includes("EN DIRECTO AHORA"), "directo sin mezclar sin empezar");
assert.ok(fn.includes('"INPLAY"') && fn.includes('"HT"') && fn.includes('"FT"'),
  "estados SportAPI reconocidos, no solo Football-Data");
assert.ok(fn.includes("isStaleLive") && fn.includes("165 * 60 * 1000"),
  "directo congelado etiquetado sin actualizar, como marcadores (#123)");
assert.ok(fn.includes("sin markdown"), "respuesta en texto plano para el chat");
assert.ok(fn.includes("detectComp(question)"), "competición detectada una sola vez");

// --- Agente IA (cliente) ---
const agente = read("agente-ia.js");
assert.ok(agente.includes("chipsForPage"), "sugerencias según la página");
assert.ok(agente.includes("¿Qué hay en directo ahora?"), "chip de directo");
assert.ok(agente.includes("cleanAnswer"), "markdown del modelo no llega crudo");
assert.ok(agente.includes("addRetry") && agente.includes("ask(question, true)"),
  "reintento sin duplicar tu mensaje");

// --- Comunidad: ranking de puntos en servidor ---
const mig = read("supabase/migrations/20261219230000_comunidad_ranking_puntos.sql");
assert.ok(mig.includes("community_points_leaderboard"), "RPC del ranking de comunidad");
assert.ok(mig.includes("security definer") && mig.includes("set search_path to ''"),
  "RPC con el patrón seguro de porra_ranking");
assert.ok(mig.includes("pr.username like '%@%'"), "un correo jamás se muestra");
assert.ok(mig.includes("grant execute") && mig.includes("to anon, authenticated"),
  "ranking público de solo lectura");
assert.ok(!mig.includes("activity_seconds") && !mig.includes("last_heartbeat"),
  "sin datos de actividad en el ranking");

const juegos = read("juegos.html");
assert.ok(juegos.includes('id="communityLeaderboard"'), "ranking de comunidad en el hub");
assert.ok(juegos.includes("db.rpc('community_points_leaderboard')"), "ranking desde el servidor");
assert.ok(juegos.includes("communityRetry"), "reintento si la RPC aún no está");
assert.ok(juegos.includes("COMMUNITY_LEVELS"), "nivel junto a cada nombre");

// --- Porra ---
const porra = read("porra.html");
assert.ok(porra.includes('id="saveAll"') && porra.includes("GUARDAR TODOS"),
  "guardar todos los pronósticos de una vez");
assert.ok(porra.includes("paintCountdowns") && porra.includes("cierra en"),
  "cuenta atrás al cierre");
assert.ok(porra.includes("🔒 cerrado"), "tarjeta bloqueada al pitido sin recargar");
assert.ok(porra.includes("paintRanking") && porra.includes("you-chip"),
  "medallas y tu fila en el ranking de la porra");
assert.ok(porra.includes('event==="SIGNED_IN"'), "entrar/salir refresca la porra");
assert.ok(porra.includes('db.rpc("porra_submit"'), "el servidor sigue validando");

// --- Sesión coherente ---
const cuenta = read("cuenta.js");
assert.ok(cuenta.includes('detail: { username: "" }'),
  "al cerrar sesión se avisa y desaparece el TÚ de las clasificaciones");
const rewards = read("community-rewards.js");
assert.ok(rewards.includes("INICIA SESIÓN PARA GIRAR ↗"),
  "ruleta sin sesión lleva a entrar, no botón muerto");

console.log("juegos-agente-comunidad-124: ok");
