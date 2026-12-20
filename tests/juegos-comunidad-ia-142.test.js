// Tanda tras PR #141: rankings con empates y tu posición, IA con
// nueva conversación/copiar y comunidad que se refresca al volver.
// Ejecutar: node tests/juegos-comunidad-ia-142.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Juegos: empates compartidos, resumen propio y refresco sin recargar
const juegos = read("juegos.html");
assert.ok(juegos.includes("function rankPositions"), "posiciones con empates");
assert.ok(juegos.includes("medals[pos-1]"), "medalla por posición, no por orden");
assert.ok(juegos.includes("paintRankSummary('leaderSummary'"), "tu posición en Basket");
assert.ok(juegos.includes("paintRankSummary('communitySummary'"), "tu posición en comunidad");
assert.ok(juegos.includes("te faltan"), "distancia al de arriba");
assert.ok(juegos.includes("id=\"leaderRefresh\"") && juegos.includes("id=\"communityRefresh\""), "actualizar rankings a mano");
assert.ok(juegos.includes("addEventListener('online'"), "rankings al volver la conexión");
assert.ok(juegos.includes(".slice(0,40)"), "username público acotado");
assert.ok(!juegos.includes("r.email") && !juegos.includes("player_email"), "nunca el correo en rankings");

// Agente IA: nueva conversación, copiar, contador y parcial conservado
const agente = read("agente-ia.js");
assert.ok(agente.includes("pc-ia-clear"), "botón nueva conversación");
assert.ok(agente.includes("history = [];"), "nueva conversación limpia historial");
assert.ok(agente.includes("clearBtn.disabled = true"), "no limpiar a mitad de respuesta");
assert.ok(agente.includes("addCopy(thinking, answer)"), "copiar respuesta");
assert.ok(agente.includes("pc-ia-count") && agente.includes("Te quedan"), "contador de caracteres");
assert.ok(agente.includes('cleanAnswer(text) + "\\n(" + streamError + ")"'), "parcial del stream no se pierde");
const agenteCss = read("agente-ia.css");
assert.ok(agenteCss.includes(".pc-ia-clear"), "estilo nueva conversación");

// Comunidad: monedero al volver, check-in con reintento, rueda segura
const points = read("community-points.js");
assert.ok(points.includes('addEventListener("online",()=>heartbeat(true))'), "puntos al volver la conexión");
assert.ok(points.includes('lastActivity=Date.now();heartbeat();'), "puntos al volver a la pestaña");
assert.ok(points.includes('toLocaleString("es-ES")+" PUNTOS"'), "puntos con formato es-ES");
const rewards = read("community-rewards.js");
assert.ok(rewards.includes("async function claim(retried=false)"), "check-in con un reintento");
assert.ok(rewards.includes("claim(true)"), "reintento automático del check-in");
assert.ok(rewards.includes('wheel.classList.remove("is-waiting","is-spinning");return;'), "premio nuevo no deja la rueda girando");
assert.ok(rewards.includes("usedToday=false;paintSpinButton();"), "sin tirada hoy el botón se reactiva");

// SW sube para que el precache recoja IA/comunidad nuevos
assert.ok(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 35, "SW v35 o posterior");

console.log("juegos-comunidad-ia-142: OK");
