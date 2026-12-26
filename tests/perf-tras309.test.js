/* Rendimiento/PWA/movil tras #309 (SW v142): content-visibility
   movil en listas largas que aun pintaban todo (calendario por
   competicion, equipos, clasificaciones), mismo patron ya usado
   en marcadores/basket/fantasy/portada. Directo 10 s y contador
   privado intactos. Ejecutar: node tests/perf-tras309.test.js */
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
assert(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=142,"SW v142 o posterior");
assert(read("calendario.css").includes(".daily-competition{content-visibility:auto"),"calendario content-visibility");
assert(read("equipos.css").includes(".grid .team{content-visibility:auto"),"equipos content-visibility");
assert(read("clasificaciones.css").includes(".tablebox{content-visibility:auto"),"clasificaciones content-visibility");
assert(read("marcadores.js").includes("liveSoon?10000:60000"),"directo 10 s intacto");
assert(read("index.html").includes("data-pc-visitas-hoy hidden"),"contador privado intacto");
console.log("perf-tras309 ok");
