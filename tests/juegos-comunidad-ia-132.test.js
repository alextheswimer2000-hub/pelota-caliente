// Tanda tras PR #129/#131: sesiones sin cruce, anti dobles envíos
// compartidos, ranking sin perder avisos e IA con directo fresco.
// Ejecutar: node tests/juegos-comunidad-ia-132.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Cuenta: identidad de otra sesión nunca se pinta ni hereda saldo
const cuenta = read("cuenta.js");
assert.ok(cuenta.includes("identityToken"), "carga de identidad con token");
assert.ok(cuenta.includes("identity?.id === user.id ? identity.points : 0"), "saldo solo del mismo usuario");
assert.ok(cuenta.includes("TOKEN_REFRESHED"), "refrescar token no recarga identidad");
assert.ok(cuenta.includes("profileBusy"), "guardar perfil no se duplica");
assert.ok(cuenta.includes("if (!authSeen) loadIdentity"), "getSession viejo no resucita sesión");

// Puntos y ruleta: resultados de otra sesión no se pintan
const points = read("community-points.js");
assert.ok(points.includes("userId!==owner"), "heartbeat con dueño");
const rewards = read("community-rewards.js");
assert.ok((rewards.match(/userId!==owner/g) || []).length >= 3, "ruleta/check-in con dueño tras animación y error");

// Porra: cargas con token, botón sin sesión cerrado
const porra = read("porra.html");
assert.ok(porra.includes("loadToken") && porra.includes("rankingToken"), "porra sin carreras de carga");
assert.ok(porra.includes("btn.disabled=closed||!user"), "sin sesión no se reactiva guardar");

// Juegos: ranking con token y aviso que no se pierde en el freno
const juegos = read("juegos.html");
assert.ok(juegos.includes("communityToken"), "ranking comunidad con token");
assert.ok(juegos.includes("communityRefreshTimer"), "refresco tras ruleta no se pierde");

// Fantasy/Basket: frenos compartidos y usuario nulo seguro
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("leagueBusy=true;try{"), "Liga Global comparte freno con ligas privadas");
assert.ok(fantasy.includes("competitionSlug=competition"), "equipo aleatorio con guarda de sesión/competición");
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("user?.user_metadata?.username"), "fin de partida sin sesión no rompe");
assert.ok(basket.includes("duelData.winner_is_me"), "duelo sin UUID del rival (winner_is_me)");
assert.ok(!basket.includes("winner_id"), "cliente sin winner_id");

// Agente IA cliente: reintento viejo fuera, error de stream visible
const agente = read("agente-ia.js");
assert.ok(agente.includes("pc-ia-retry"), "reintentos viejos se retiran");
assert.ok(agente.includes("streamError"), "error en stream se enseña con reintento");

// Agente IA Edge: directo fresco, caché que sobrevive a la red, finde
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("loadSite(timeSensitive(question) ? 60 * 1000"), "directo refresca datos si tienen >60 s");
assert.ok(fn.includes("refreshingPromise"), "un solo refresco en vuelo");
assert.ok(fn.includes("!gotMatches && !gotDocs"), "fallo de red no borra la caché buena");
assert.ok(fn.includes("weekendOffsets"), "este finde es sábado y domingo");
assert.ok(fn.includes("esta noche"), "esta noche es hoy");
assert.ok(fn.includes("agente-ia:ip:"), "límite por IP antes que el global");
assert.ok(fn.includes("completed && !full.trim()"), "stream vacío da error explícito");
assert.ok(fn.includes("di SIEMPRE el marcador"), "directo siempre con marcador");
assert.ok(fn.includes("enumera los partidos de AMBOS días"), "finde con los dos días");

// Migración porra: estados cerrados y grants mínimos
const mig = read("supabase/migrations/20261219240000_porra_cierre_y_grants.sql");
assert.ok(mig.includes("'CANCELLED','POSTPONED','ABANDONED','AWARDED'"), "porra cerrada en partidos anulados");
assert.ok(mig.includes("revoke all on function public.porra_ranking(date) from public"), "ranking sin EXECUTE público");

assert.ok(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 32,
  "caché renovada (v32 o posterior)");
console.log("juegos-comunidad-ia-132: ok");
