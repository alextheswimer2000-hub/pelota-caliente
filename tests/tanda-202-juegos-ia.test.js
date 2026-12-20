// Tanda tras PR #201: juegos/IA/comunidad.
// Ejecutar: node tests/tanda-202-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Basket: el reintento de resultado reenvia la misma partida/duelo,
// no arranca una nueva perdiendo la marca.
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("let pendingFinish=false"), "basket pendingFinish");
assert.ok(basket.includes("if(pendingFinish){finishGame();return;}"), "basket boton reintenta envio");
assert.ok(basket.includes("pendingFinish=true;finishBusy=false;$('start').disabled=false;$('start').textContent='REINTENTAR RESULTADO';renderTournament()"), "basket partida normal conserva reintento");
assert.ok(basket.includes("if(pendingFinish&&user)"), "basket reenvio al recuperar conexion");

// Fantasy: guardado de alineacion/tacticas fallido se reintenta solo.
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("teamSettingsPendingSave=true"), "fantasy marca guardado pendiente");
assert.ok(fantasy.includes("function retryTeamSettings()"), "fantasy reintento con freno");
assert.ok(fantasy.includes('window.addEventListener("online",retryTeamSettings)'), "fantasy reintento al volver la red");

// Porra: borrador local sin guardar, recuperado y borrado al guardar.
const porra = read("porra.html");
assert.ok(porra.includes("pelota-caliente-porra-borrador"), "porra borrador local");
assert.ok(porra.includes("Borrador sin guardar (recuperado)"), "porra borrador recuperado");
assert.ok(porra.includes("porraDraftClear(match.match_id)"), "porra borrador fuera al guardar");
assert.ok(porra.includes("porraDraftSave(card._match.match_id"), "porra azar tambien es borrador");

// Carrera apaisado: foto del partido al salir/cambiar de app.
const carrera = read("modo-carrera.html");
assert.ok(carrera.includes('window.addEventListener("pagehide"'), "carrera pagehide guarda foto");
assert.ok(carrera.includes("persistLiveMatchSnapshot();\n  if(m?.clockTimer)"), "carrera foto antes de pausar reloj");

// Chat: reconexion sola al recuperar red o volver a la pestana.
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes("function chatRetry()"), "chat reintento automatico");
assert.ok(index.includes('window.addEventListener("online",chatRetry)'), "chat reintento online");
assert.ok(!index.includes("cierra y vuelve a abrir para reintentar"), "chat ya no exige cerrar/abrir");

// Agente IA: estadio/jornada y V/E/D sin perderlos al fusionar, y
// cortes sin inventar TV/entradas/arbitro/lesionados/contratos.
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("venue: String(p.estadio"), "agente conserva estadio heredado");
assert.ok(fn.includes("timeConfirmed: p.hora_confirmada === false"), "agente hora por confirmar");
assert.ok(fn.includes("won: Number(r.ganados)"), "agente clasificacion V/E/D");
assert.ok(fn.includes("GF ${r.gf} GC ${r.ga}"), "agente goles favor/contra");
assert.ok(fn.includes("noDataIntent"), "agente corte TV/entradas/arbitro");
assert.ok(fn.includes("que canal|en que canal"), "agente canal TV sin inventar");
assert.ok(fn.includes("lesionados|bajas|sancionados"), "agente bajas sin inventar");
assert.ok(fn.includes("noDataIntent &&") === false && fn.includes("!basketNewsIntent"), "noticias de eso si van al modelo");

// SW v63 o posterior para que la PWA recoja la tanda.
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 63, "SW v63+");

console.log("tanda-202-juegos-ia: OK");
