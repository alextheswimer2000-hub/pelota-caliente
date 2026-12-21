const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
for(const base of ["clasificaciones","equipos","estadisticas","estadisticas-editoriales","salud-fuentes"]){
 const h=read(base+".html");
 assert.ok(Buffer.byteLength(h)<10000,base+" ligero: "+Buffer.byteLength(h));
 assert.ok(h.includes(`<link rel="stylesheet" href="./${base}.css">`),base+" enlaza css");
 assert.ok(h.includes(`<script src="./${base}.js"></script>`),base+" enlaza js en su punto");
 assert.ok(h.includes(`<link rel="preload" as="script" href="./${base}.js" fetchpriority="low">`),base+" preload js");
 assert.ok(read(base+".css").length>1500&&read(base+".js").length>3000,base+" piezas con contenido");
 /* Cascada intacta: el CSS de pagina sigue antes de accesibilidad.css. */
 assert.ok(h.indexOf(base+".css")<h.indexOf("accesibilidad.css"),base+" cascada intacta");
 /* Registro del SW sigue inline en cada pagina. */
 assert.ok(h.includes("serviceWorker"),base+" registro SW inline");
}
/* Arranque intacto donde habia patron defer+DOMContentLoaded. */
for(const base of ["clasificaciones","equipos"]){
 const h=read(base+".html");
 assert.ok(read(base+".js").includes('document.addEventListener("DOMContentLoaded"'),base+" arranque DOMContentLoaded");
 assert.ok(h.indexOf("supabase-guard.js")<h.indexOf(`<script src="./${base}.js">`),base+" js tras la guarda");
}
/* Las cinco ya iban precacheadas: sin sus piezas en APP_SHELL, sin red
   abririan sin estilos ni script tras la primera visita. */
const shell=read("sw.js").split("APP_SHELL = [")[1].split("];")[0];
for(const base of ["clasificaciones","equipos","estadisticas","estadisticas-editoriales","salud-fuentes"])
 for(const ext of ["html","css","js"])
  assert.ok(shell.includes(`"./${base}.${ext}"`),"precache "+base+"."+ext);
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=93,"SW v93 o posterior");
/* Directo 10s y contador privado intactos: este frente no los toca. */
assert.ok(read("marcadores.js").includes("liveSoon?10000:60000"),"directo 10s intacto");
assert.ok(read("visitas.js").includes("PRIVADO"),"contador privado intacto");
console.log("perf-clasificaciones-equipos-estadisticas OK");
