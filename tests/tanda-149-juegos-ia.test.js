// Tanda tras PR #148: juegos/comunidad/agente IA.
// Ejecutar: node tests/tanda-149-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js","modo-carrera-arranque.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA cliente: chips segun seccion sin recargar
const agente = read("agente-ia.js");
assert.ok(agente.includes("function renderChips()"), "chips repintables");
assert.ok(agente.includes('window.addEventListener("hashchange", renderChips)'), "chips al cambiar #acb/#nba");
assert.ok(agente.includes("warm(); renderChips();"), "chips frescos al abrir");

// Agente IA backend
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("(primera|segunda) (parte|mitad|jornada|vuelta"), "segunda parte no es Segunda Division");
assert.ok(fn.includes('a === "primera" || a === "segunda"'), "alias sueltos fuera con parte/mitad");
assert.ok(fn.includes("Respuesta cortada: inténtalo otra vez."), "stream cortado no pasa por bueno");
assert.ok(fn.includes("Ultimo trozo sin salto de linea"), "resto del stream sin perder");
assert.ok(fn.includes("no marcadores ni clasificaciones"), "baloncesto sin inventar marcadores");

// Porra: cierre exacto, guardar solo cambios, empates, progreso
const porra = read("porra.html");
assert.ok(porra.includes("const msLeft=kickoff-now,mins=Math.ceil(msLeft/60000)"), "no cierra 30 s antes");
assert.ok(porra.includes("if(msLeft<=0)"), "cierre al pitido");
assert.ok(!porra.includes("Math.round((kickoff-now)/60000)"), "sin redondeo de cierre");
assert.ok(porra.includes("mine.home_goals!==Number(h.value)"), "guardar todos solo cambios");
assert.ok(porra.includes("No hay pronósticos nuevos o cambiados"), "aviso sin cambios");
assert.ok(porra.includes("medals[pos-1]||pos"), "medallas con empates compartidos");
assert.ok(porra.includes("const myPos=me>=0?1+data.filter"), "mi puesto con empates");
assert.ok(porra.includes("if(!porraMatches.length){box.hidden=true;return;}"), "progreso oculto sin partidos");
assert.ok(porra.includes(".sort((a,b)=>new Date(a.kickoff)-new Date(b.kickoff))[0]"), "proximo cierre por hora");

// Fantasy: deadline sin inundar lector de pantalla ni carreras
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes('banner.setAttribute("role","timer")'), "deadline role timer");
assert.ok(!fantasy.includes('banner.setAttribute("aria-live","polite")'), "sin aria-live cada segundo");
assert.ok(fantasy.includes("var token=++loadToken,comp=competition"), "deadline con token");
assert.ok(fantasy.includes('document.visibilityState==="visible")tick()'), "tick pausado oculto");

// Ruleta/puntos: cambiar de sesion en vuelo no pierde check-in ni monedero
assert.ok(read("community-rewards.js").includes("if(userId&&userId!==owner)claim();"), "re-claim tras cambio de sesion");
const points = read("community-points.js");
assert.ok(points.includes("if(busy){pendingRefresh=true;return;}"), "heartbeat pendiente siempre");
assert.ok(points.includes("if(pendingRefresh&&userId)"), "refresco al acabar el heartbeat");

// Modo Carrera apaisado: puerta con foco y reset al salir
const carrera = read("modo-carrera.html");
assert.ok(carrera.includes('id="careerLandscapeGate" role="dialog" aria-modal="true"'), "puerta dialogo modal");
assert.ok(carrera.includes('classList.remove("career-game-active","pc-portrait-ok")'), "vertical se resetea al salir");
assert.ok(carrera.includes("function focusGate()"), "foco a la puerta al aparecer");

// Basket: salir de fullscreen con Esc desbloquea y repinta
assert.ok((read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js")).includes("screen.orientation.unlock();requestAnimationFrame(()=>drawCourt())"), "fullscreenchange sincroniza");

// SW: agente/comunidad precacheados, version nueva
assert.ok(/pelota-caliente-v\d+/.test(read("sw.js")), "SW versionado");
console.log("tanda-149-juegos-ia OK");
