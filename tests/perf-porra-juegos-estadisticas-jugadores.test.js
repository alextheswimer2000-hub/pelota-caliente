const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
for(const [html,css,js,max] of [["porra.html","porra.css","porra.js",10000],["juegos.html","juegos.css","juegos.js",14000],["estadisticas-jugadores.html","estadisticas-jugadores.css","estadisticas-jugadores.js",12000]]){
 const h=read(html);
 assert.ok(Buffer.byteLength(h)<max,html+" ligero: "+Buffer.byteLength(h));
 assert.ok(h.includes(`<link rel="stylesheet" href="./${css}">`),html+" enlaza css");
 assert.ok(h.includes(`<script src="./${js}"></script>`),html+" enlaza js en su punto");
 assert.ok(h.includes(`<link rel="preload" as="script" href="./${js}" fetchpriority="low">`),html+" preload js");
 assert.ok(read(css).length>3000&&read(js).length>9000,html+" piezas con contenido");
 /* Arranque intacto: el script sigue registrando en DOMContentLoaded
    tras Supabase+guarda con defer, y la identidad temprana (donde
    existia) sigue inline antes que la cuenta. */
 assert.ok(read(js).includes('document.addEventListener("DOMContentLoaded"'),html+" arranque DOMContentLoaded");
 assert.ok(h.indexOf("supabase-guard.js")<h.indexOf(`<script src="./${js}">`),html+" js tras la guarda");
 assert.ok(h.indexOf(css)<h.indexOf("accesibilidad.css"),html+" cascada intacta");
}
/* Las tres ya iban precacheadas: sin sus piezas en APP_SHELL, sin red
   abririan sin estilos ni script tras la primera visita. */
const shell=read("sw.js").split("APP_SHELL = [")[1].split("];")[0];
for(const p of ["porra.html","porra.css","porra.js","juegos.html","juegos.css","juegos.js","estadisticas-jugadores.html","estadisticas-jugadores.css","estadisticas-jugadores.js"])
 assert.ok(shell.includes(`"./${p}"`),"precache "+p);
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=93,"SW v93 o posterior");
console.log("perf-porra-juegos-estadisticas-jugadores OK");
