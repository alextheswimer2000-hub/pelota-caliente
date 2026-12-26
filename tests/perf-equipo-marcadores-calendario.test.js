const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
for(const [html,css,js,max] of [["equipo.html","equipo.css","equipo.js",14000],["marcadores.html","marcadores.css","marcadores.js",10000],["calendario.html","calendario.css","calendario.js",11000]]){
 const h=read(html);
 assert.ok(Buffer.byteLength(h)<max,html+" ligero: "+Buffer.byteLength(h));
 assert.ok(h.includes(`<link rel="stylesheet" href="./${css}">`),html+" enlaza css");
 assert.ok(h.includes(`<script src="./${js}"></script>`)||h.includes(`<script defer src="./${js}"></script>`),html+" enlaza js en su punto");
 assert.ok(h.includes(`<link rel="preload" as="script" href="./${js}" fetchpriority="low">`),html+" preload js");
 assert.ok(read(css).length>10000&&read(js).length>20000,html+" piezas con contenido");
 assert.ok(read("sw.js").includes(`"./${css}"`)&&read("sw.js").includes(`"./${js}"`),html+" piezas en SW");
 /* El CSS de pagina sigue antes de accesibilidad.css (misma cascada). */
 assert.ok(h.indexOf(css)<h.indexOf("accesibilidad.css"),html+" cascada intacta");
}
/* Marcadores/calendario/portada precacheados con sus piezas: sin red
   no abren sin estilos ni script tras la primera visita. */
const shell=read("sw.js").split("APP_SHELL = [")[1].split("];")[0];
for(const p of ["portada.css","portada.js","marcadores.css","marcadores.js","calendario.css","calendario.js"])
 assert.ok(shell.includes(`"./${p}"`),"precache "+p);
/* Equipo fuera del precache: idle desde portada con sus piezas. */
assert.ok(!shell.includes('"./equipo.css"'),"equipo no crece precache");
assert.ok(read("index.html").includes('<script defer src="./portada-arranque.js"></script>'),"portada carga arranque");
assert.ok(read("portada-arranque.js").includes('["equipo.css","style"]')&&read("portada-arranque.js").includes('["equipo.js","script"]'),"idle equipo piezas");
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=93,"SW v93 o posterior");
/* El calendario general no descarga Supabase al abrir: la sincronización
   de equipos favoritos solicita el cliente solo tras una acción del usuario. */
const calendarHtml=read("calendario.html"),calendarJs=read("calendario.js");
assert.ok(!calendarHtml.includes("supabase-js@2.49.4"),"calendario no carga Supabase al inicio");
assert.ok(!calendarHtml.includes("supabase-guard.js"),"calendario no instala el cliente degradado sin necesidad");
assert.ok(calendarJs.includes("function getCalendarAccount()"),"cliente Supabase diferido");
assert.ok(calendarJs.includes("account=await getCalendarAccount()"),"favoritos sincronizan al abrir su filtro");
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=140,"SW v140 o posterior");
console.log("perf-equipo-marcadores-calendario OK");
