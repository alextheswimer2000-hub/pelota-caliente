// Frente C: pulido de juegos y agente IA.
// - Agente: "primera rfef" no es LaLiga (gana la forma más larga),
//   pasado mañana/anteayer, página con lista blanca en el prompt y
//   límite antiabuso cerrado si falta el cliente admin.
// - Cliente del agente: timeout, chips bloqueados mientras piensa y
//   Escape devuelve el foco.
// - Porra: goles enteros estrictos, hora de Madrid y guardado con
//   red caída sin dejar el botón muerto.
// - Ruleta/Basket/Fantasy/Carrera: sin doble envío ni errores crudos,
//   reduced-motion respetado y renders tardíos sin petar.
// Ejecutar: node tests/frente-c-juegos-agente.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("a.length > compLen"), "competición por coincidencia más larga");
assert.ok(fn.includes("pasado manana") && fn.includes("anteayer"), "pasado mañana y anteayer");
assert.ok(fn.includes("/^[a-z0-9-]+\\.html$/"), "página con lista blanca en el prompt");
assert.ok(fn.includes("if (!admin) return reply"), "sin admin no hay agente sin límite");
assert.ok(fn.includes("no es una fuente de datos"), "el historial no manda sobre el contexto");

const agente = read("agente-ia.js");
assert.ok(agente.includes("AbortController") && agente.includes("armTimer(20000)")
  && agente.includes("armTimer(15000)"), "timeout del agente por inactividad");
assert.ok(agente.includes('c.disabled = true'), "chips bloqueados mientras piensa");
assert.ok(agente.includes('toggle(false); btn.focus()'), "Escape devuelve el foco");

const porra = read("porra.html");
assert.ok(porra.includes("/^\\d{1,2}$/"), "goles enteros estrictos");
assert.ok(porra.includes('timeZone:"Europe/Madrid"'), "hora de la porra en Madrid");
assert.ok(porra.includes("Sin conexión: no se pudo guardar"), "porra avisa si cae la red");
assert.ok(porra.includes("Promise.all([loadCrests()"), "escudos y sesión en paralelo");

const rewards = read("community-rewards.js");
assert.ok(!rewards.includes("error.message||\"No se pudo cargar"), "ruleta sin error crudo");
assert.ok(rewards.includes("prefers-reduced-motion"), "ruleta respeta reduced-motion");

assert.ok(read("juegos.html").includes("!data||!data.length"), "clasificación sin datos no peta");
assert.ok((read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js")).includes("ballBusy"), "balón sin doble envío");
assert.ok((read("fantasy.html")+read("fantasy.css")+read("fantasy.js")).includes("existingBtn.disabled"), "equipo aleatorio sin doble envío");

const carrera = read("modo-carrera.html");
assert.ok(carrera.includes("cambió de pestaña cargando"), "ruleta Carrera: render tardío seguro");
assert.ok(carrera.includes("spin.isConnected"), "ruleta Carrera: premio solo si sigue en pantalla");
assert.ok(!carrera.includes("alert(error.message);spin.disabled=false"), "ruleta Carrera sin error crudo");

console.log("frente-c-juegos-agente.test.js OK");
