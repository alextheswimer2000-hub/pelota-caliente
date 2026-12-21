// Tanda tras PR #164: juegos/comunidad/agente IA.
// Ejecutar: node tests/juegos-comunidad-ia-165.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA: "esta mañana" es hoy, no mañana (probado en vivo: la
// agenda de LaLiga de mañana salía como si fuera de esta mañana).
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("hoy|esta manana|esta noche"), "esta manana = hoy");
assert.ok(fn.includes("manana (por la|a la)"), "manana por la manana = manana");
// Alias europeos que la gente usa de verdad
assert.ok(fn.includes('"copa de europa"'), "Copa de Europa = Champions");
assert.ok(fn.includes('"liga de campeones"'), "Liga de Campeones = Champions");
assert.ok(fn.includes('"liga europa"'), "Liga Europa = Europa League");
// "primera jornada de la Premier" no es LaLiga
assert.ok(fn.includes("parte|mitad|jornada|vuelta"), "primera jornada no filtra a LaLiga");
// El recorte de contexto no parte un marcador (80-79 -> 80-7)
assert.ok(fn.includes('lastIndexOf(" ", 350)'), "recorte en limite de palabra");

// Juegos/comunidad: aria-live solo en el resumen, no en la lista entera
const juegos = read("juegos.html");
assert.ok(!juegos.includes('id="leaderboard" class="muted" aria-live'), "sin aria-live en lista basket");
assert.ok(!juegos.includes('id="communityLeaderboard" class="muted" aria-live'), "sin aria-live en lista comunidad");
assert.ok(juegos.includes('id="communitySummary" class="rank-summary" aria-live="polite"'), "resumen sigue anunciando");
// Honesto si quedas fuera de los primeros devueltos por la RPC
assert.ok(juegos.includes("No apareces entre los primeros de este ranking"), "texto honesto ranking");
assert.ok(!juegos.includes("Aún no apareces en este ranking"), "sin texto caducado");

// Porra: el progreso aria-live no se reasigna cada 10 s si no cambia
const porra = read("porra.html");
assert.ok(porra.includes("if(progressEl.textContent!==progressText)"), "progreso solo si cambia");
assert.ok(porra.includes("setInterval(paintCountdowns,10000)"), "cuenta atras sigue cada 10 s");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 47, "SW v47 o posterior");
console.log("juegos-comunidad-ia-165 OK");
