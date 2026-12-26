/* Rendimiento movil tras #329 (SW v148): el mercado de Modo Carrera
   pintaba TODOS los candidatos (cientos de tarjetas con cara) de
   golpe; ahora filtra/ordena en datos y pinta tandas de 30 con
   mostrar mas, como el mercado Fantasy de #324. Seguir/prioridad
   desde la lista de seguimiento ya no exigen la tarjeta pintada.
   Ejecutar: node tests/perf-tras329.test.js */
const fs = require("fs"), assert = require("assert");
const read = f => fs.readFileSync(f, "utf8");
assert(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 148, "SW v148 o posterior");
const carrera = read("modo-carrera.js");
assert(!carrera.includes("candidates.sort((a,b)=>(b.current_overall??0)-(a.current_overall??0)).map(marketRow)"), "fuera pintar todos los candidatos");
assert(carrera.includes("let marketVisible=30"), "mercado arranca en 30");
assert(carrera.includes("filtered.slice(0,marketVisible).map(marketRow)"), "solo se pinta la tanda visible");
assert(carrera.includes("data-market-more") && carrera.includes("marketVisible+=30"), "boton mostrar mas suma otra tanda");
assert(carrera.includes("if(reset)marketVisible=30"), "reset al buscar/filtrar/ordenar");
assert(carrera.includes("filterMarket(false)"), "seguir/prioridad/mostrar mas conservan la tanda");
assert(carrera.includes("const saveMarketPriority=async") && carrera.includes("const toggleMarketWatch=async"), "guardado compartido tarjeta y seguimiento");
assert(!carrera.includes("marketBody.querySelector('[data-watch=") && !carrera.includes("marketBody.querySelector('[data-priority="), "el seguimiento no depende de la tarjeta pintada");
assert(carrera.includes("makeTransferOffer(offerButton.dataset.offer)"), "negociar sigue en la tarjeta");
assert(carrera.includes("makeTransferOffer(offer.dataset.scoutOffer)"), "negociar sigue en el seguimiento");
const hub = read("modo-carrera-hub.css");
assert(hub.includes("#workspaceContent .market-player-card{content-visibility:auto"), "tarjetas mercado content-visibility");
assert(hub.includes(".market-more{"), "estilo boton mostrar mas");
assert(hub.includes(".workspace-tabs,#pcBottomNav{backdrop-filter:none"), "sin desenfoque en pestanas/barra Carrera movil");
console.log("perf-tras329 ok");
