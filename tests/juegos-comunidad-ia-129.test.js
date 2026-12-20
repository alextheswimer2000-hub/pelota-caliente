// Tanda tras PR #128: anti dobles envíos, sesión limpia en porra,
// ranking vivo y agente IA sin caché caducada del directo.
// Ejecutar: node tests/juegos-comunidad-ia-129.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA (Edge): caché por página, TTL corto en directo, sin cortadas
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes('page + "|"'), "la caché distingue la página");
assert.ok(fn.includes("timeSensitive(question) ? 45 * 1000"), "directo/marcadores cachean 45 s, no 5 min");
assert.ok(fn.includes("completed && full.trim()"), "una respuesta cortada no se cachea");
assert.ok(fn.includes("resultIntent ? [-1, 0]"), "resultados sin día miran ayer y hoy");

// Agente IA (cliente): parar, accesibilidad, errores claros
const agente = read("agente-ia.js");
assert.ok(agente.includes('send.textContent = "Parar"'), "se puede parar la respuesta");
assert.ok(agente.includes("stoppedByUser"), "parar conserva lo ya recibido");
assert.ok(agente.includes('thinking.setAttribute("aria-hidden", "true")'), "el lector no oye cada trozo");
assert.ok(agente.includes("r.status === 429"), "error no-JSON con mensaje claro");
assert.ok(read("agente-ia.css").includes(".pc-ia-chip{min-height:44px"), "chips táctiles de 44px");

// Porra: sesión limpia, anti doble, guardar todos en paralelo
const porra = read("porra.html");
assert.ok(porra.includes("const preds={};") && porra.includes("myPreds=preds;")
  && porra.includes("if(token!==loadToken)return;"),
  "cerrar sesión no deja pronósticos del anterior");
assert.ok(porra.includes("if(card._saving)return false;"), "una tarjeta no se guarda dos veces");
assert.ok(porra.includes("let saveAllBusy=false;"), "guardar todos no se duplica");
assert.ok(porra.includes("cards.slice(i,i+4)"), "guardar todos en paralelo de 4 en 4");
assert.ok(porra.includes('role="progressbar"'), "progreso accesible");
assert.ok(porra.includes("Tu sesión ha caducado"), "error de sesión claro");

// Comunidad: ranking vivo, ruleta sin bloqueo silencioso, puntos encolados
assert.ok(read("juegos.html").includes("pelota:refresh-points"), "ranking se refresca tras la ruleta");
const rewards = read("community-rewards.js");
assert.ok(rewards.includes("claimBusy") && rewards.includes("UN MOMENTO"), "check-in no bloquea la ruleta en silencio");
assert.ok(rewards.includes("userId!==owner"), "resultados de otra sesión no se pintan");
const points = read("community-points.js");
assert.ok(points.includes("pendingRefresh"), "refresh de puntos no se pierde");
assert.ok(points.includes("heartbeat(true)"), "refresh tras ruleta es inmediato");

// Fantasy y Basket: anti doble toque
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("let leagueBusy=false;"), "crear/unirse a liga no se duplica");
assert.ok(fantasy.includes('autocapitalize="characters"'), "código de invitación en mayúsculas en móvil");
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("pcOnce('duel-create:'"), "retos no se duplican");
assert.ok(basket.includes("pcOnce('friend-reply:'"), "amistades no se duplican");
assert.ok(basket.includes("pcOnce('duel-start:'"), "inicio de duelo no se duplica");

assert.ok(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 30,
  "caché renovada (v30 o posterior)");
console.log("juegos-comunidad-ia-129: ok");
