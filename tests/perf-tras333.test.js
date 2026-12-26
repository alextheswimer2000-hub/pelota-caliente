/* Rendimiento movil tras #333 (SW v150): el ranking de
   estadisticas-jugadores pintaba hasta 100 filas de golpe y
   reconstruia los dos desplegables del comparador (cientos de
   opciones x2) en cada render, tambien al teclear en el buscador
   o cambiar de metrica. Ahora pinta tandas de 30 con mostrar mas
   (tope 100, reset al buscar/filtrar/cambiar de metrica) y solo
   reconstruye los desplegables si cambia la firma del conjunto.
   Ademas fmt/setStatus no estaban definidos en ningun script de
   la pagina y load() moria con ReferenceError.
   Ejecutar: node tests/perf-tras333.test.js */
const fs = require("fs"), assert = require("assert");
const read = f => fs.readFileSync(f, "utf8");
assert(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 150, "SW v150 o posterior");
const js = read("estadisticas-jugadores.js");
assert(!js.includes("sorted.slice(0,100)"), "fuera pintar 100 filas de golpe");
assert(js.includes("let rankingVisible=30"), "ranking arranca en 30");
assert(js.includes("sorted.slice(0,Math.min(rankingVisible,100))"), "solo se pinta la tanda visible, tope 100");
assert(js.includes("const rankingTotal=Math.min(sorted.length,100)"), "tope total 100");
assert(js.includes('more.className="ranking-more"') && js.includes("rankingVisible+=30;render(false)"), "boton mostrar mas suma otra tanda sin reset");
assert(js.includes("if(rankingTotal>rankingVisible)"), "boton solo si quedan filas bajo el tope");
assert(js.includes("function render(reset=true)") && js.includes("if(reset)rankingVisible=30"), "reset al buscar/filtrar/metrica");
assert(js.includes('$("position").addEventListener("change",()=>render())'), "filtrar posicion resetea");
assert(js.includes('$("search").addEventListener("input",()=>render())'), "buscar resetea");
assert(js.includes("activeMetric=b.dataset.metric;render()"), "cambiar de metrica resetea");
assert(js.includes("compareSignature=null"), "firma del comparador arranca vacia");
assert(js.includes('opts.map(p=>p.player_id+"|"+p.name+"|"+(p.club||"")).join("\\n")'), "firma del conjunto nombre/club/id");
assert(js.includes("if(signature!==compareSignature){compareSignature=signature;"), "desplegables solo se reconstruyen si cambia el conjunto");
assert(js.includes("if(opts.some(p=>p.player_id===previous))select.value=previous"), "seleccion previa se conserva al reconstruir");
assert(js.includes("const fmt=") && js.includes("function setStatus("), "fmt/setStatus definidos en la pagina");
const css = read("estadisticas-jugadores.css");
assert(css.includes(".ranking-more{") && css.includes("min-height:44px"), "estilo boton mostrar mas tactil");
console.log("perf-tras333 ok");
