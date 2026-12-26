/* Rendimiento/PWA/movil tras #322 (SW v146): listas largas por tandas
   con mostrar mas (mercado Fantasy 80->24 tarjetas iniciales, equipos
   180->60) y content-visibility donde faltaba (mercado, jugador,
   crear-partida). Ejecutar: node tests/perf-tras322.test.js */
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
assert(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=146,"SW v146 o posterior");
const fantasy=read("fantasy.js");
assert(fantasy.includes("marketVisible=24"),"mercado arranca en 24");
assert(fantasy.includes("filtered.slice(0,marketVisible)"),"mercado pinta solo la tanda visible");
assert(fantasy.includes('"market-more"')&&fantasy.includes("marketVisible+=24"),"boton mostrar mas suma otra tanda");
assert((fantasy.match(/marketVisible=24/g)||[]).length>=6,"reset al cargar/buscar/filtrar/ordenar/liga");
assert(fantasy.includes('.limit(80)'),"la consulta del mercado sigue trayendo hasta 80");
const equipos=read("equipos.js");
assert(equipos.includes("teamsVisible=60"),"equipos arranca en 60");
assert(equipos.includes("found.slice(0,teamsVisible)"),"equipos pinta solo la tanda visible");
assert(equipos.includes('"teams-more"')&&equipos.includes("teamsVisible+=60"),"boton mostrar mas equipos");
assert(!equipos.includes("slice(0,180)"),"fuera el tope de 180 de golpe");
assert(read("fantasy.css").includes("#market .player-card{content-visibility:auto"),"tarjetas mercado content-visibility");
assert(read("fantasy.css").includes(".market-more{"),"estilo boton mercado");
assert(read("equipos.css").includes(".teams-more{"),"estilo boton equipos");
assert(read("jugador.css").includes(".section{content-visibility:auto"),"jugador content-visibility");
assert(read("crear-partida.css").includes(".cp-club{content-visibility:auto"),"crear-partida content-visibility");
console.log("perf-tras322 ok");
