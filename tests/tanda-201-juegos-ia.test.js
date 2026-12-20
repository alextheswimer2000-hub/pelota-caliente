// Tanda tras PR #200: juegos/IA/seguridad.
// Ejecutar: node tests/tanda-201-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("footballStatsIntent"), "agente goleadores/alineaciones sin inventar");
assert.ok(fn.includes("pichichi|maximo goleador"), "agente pichichi determinista");
assert.ok(fn.includes("once titular|once inicial|convocatoria"), "agente alineaciones determinista");
assert.ok(fn.includes("footballStatsIntent && !basketNewsIntent"), "noticias de goleadores si van al modelo");
assert.ok(fn.includes("futbol sala|futbol playa|futbol femenino|liga f|champions femenina|dardos|ajedrez"), "otros deportes ampliados");
assert.ok(fn.includes("prompt inicial|mensaje inicial|system message"), "anti-fuga variantes");
assert.ok(fn.includes("lastWarmAt"), "ping con freno antiabuso");

const widget = read("agente-ia.js");
assert.ok(widget.includes("question.length < 2"), "widget pregunta minima sin reintento inutil");
assert.ok(widget.includes('enterkeyhint="send"'), "widget tecla enviar movil");

const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes("¿Borrar?"), "chat borrar con confirmacion en dos toques");
assert.ok(index.includes("deletedLive"), "chat borrado durante la carga no resucita");
assert.ok(index.includes("pendingLive"), "chat mensajes en directo durante la carga no se pierden");
assert.ok(index.includes("const stick=l.scrollHeight"), "chat no salta si lees historial");
assert.ok(index.includes('querySelectorAll(".live-chat-del")'), "chat sin botones de borrar de la sesion anterior");
assert.ok(index.includes("CHANNEL_ERROR"), "chat realtime con aviso y reintento al reabrir");
assert.ok(index.includes('role="log"'), "chat mensajes anunciables");

const porra = read("porra.html");
assert.ok(porra.includes("refreshRankingSoon"), "porra ranking al volver a la pestana");
assert.ok(porra.includes("if(!r.ok)throw"), "porra escudos con HTTP comprobado");

const juegos = read("juegos.html");
assert.ok(juegos.includes("rankingsVisibleAt"), "juegos rankings al volver con freno");

const rewards = read("community-rewards.js");
assert.ok(rewards.includes("lastClaimAt"), "ruleta check-in fallido reintenta con freno");
assert.ok(rewards.includes('window.addEventListener("online",dayRollover)'), "ruleta reintenta al recuperar conexion");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes('event==="TOKEN_REFRESHED"'), "fantasy token renovado no recarga");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("musicWasOn"), "basket musica vuelve al regresar a la pestana");

const carrera = read("modo-carrera.html");
assert.ok(carrera.includes("matchClockPausedByVisibility"), "carrera reloj pausa con pestana oculta");
assert.ok(carrera.includes("m.clockErrors<3"), "carrera error de reloj con reintentos limitados");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 62, "SW v62 o posterior");
console.log("tanda-201-juegos-ia.test.js OK");
