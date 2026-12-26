const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
/* Jugador y crear partida partidos en CSS/JS cacheables (v103):
   HTML ligero, piezas enlazadas en el mismo punto y cascada intacta
   (CSS de pagina antes de accesibilidad.css). */
for(const base of ["jugador","crear-partida"]){
 const h=read(base+".html");
 assert.ok(Buffer.byteLength(h)<10000,base+" ligero: "+Buffer.byteLength(h));
 assert.ok(h.includes(`<link rel="stylesheet" href="./${base}.css">`),base+" enlaza css");
 assert.ok(h.includes(`<script src="./${base}.js"></script>`)||h.includes(`<script defer src="./${base}.js"></script>`),base+" enlaza js en su punto");
 assert.ok(h.includes(`<link rel="preload" as="script" href="./${base}.js" fetchpriority="low">`),base+" preload js");
 assert.ok(read(base+".css").length>3000&&read(base+".js").length>10000,base+" piezas con contenido");
 assert.ok(h.indexOf(base+".css")<h.indexOf("accesibilidad.css"),base+" cascada intacta");
 assert.ok(h.includes("serviceWorker"),base+" registro SW inline");
 assert.ok(!/<style[\s>]/.test(h),base+" sin style inline");
}
/* Arranque intacto: jugador ejecuta load() al llegar su script clasico
   (sin defer, como el inline) y crear partida sigue registrando su
   DOMContentLoaded tras las guardas defer. */
assert.ok(read("jugador.js").includes("\nload();"),"jugador load() intacto");
assert.ok(!read("jugador.html").includes('<script defer src="./jugador.js">'),"jugador js sin defer");
const crear=read("crear-partida.html");
assert.ok(read("crear-partida.js").includes('document.addEventListener("DOMContentLoaded"'),"crear partida DOMContentLoaded");
assert.ok(crear.indexOf("supabase-guard.js")<crear.indexOf('<script src="./crear-partida.js">'),"crear partida js tras la guarda");
assert.ok(crear.indexOf("carrera-identidad.js")<crear.indexOf('<script src="./crear-partida.js">'),"crear partida js tras identidad");
/* Fantasy: sin CSS inline, todo al final de fantasy.css en el orden
   que tenia (tras fantasy.css y antes de navegacion/accesibilidad). */
const fantasy=read("fantasy.html"),fantasyCss=read("fantasy.css");
assert.ok(!/<style[\s>]/.test(fantasy),"fantasy sin style inline");
assert.ok(Buffer.byteLength(fantasy)<25000,"fantasy ligero: "+Buffer.byteLength(fantasy));
for(const sel of [".pc-deadline{",".fantasy-pitch{",".pc-start-grid{",".pc-fantasy-bottom{"])
 assert.ok(fantasyCss.includes(sel),"fantasy.css conserva "+sel);
assert.ok(fantasyCss.indexOf("@keyframes pcPulse")<fantasyCss.indexOf("Fantasy hub estilo SM27"),"orden deadline antes que sm27");
assert.ok(fantasyCss.indexOf("Fantasy hub estilo SM27")<fantasyCss.indexOf(".pc-start-grid{"),"orden sm27 antes que inicio");
assert.ok(fantasyCss.indexOf(".pc-start-grid{")<fantasyCss.indexOf(".pc-fantasy-bottom{display:none}@media"),"barra inferior al final");
assert.ok(fantasy.indexOf("fantasy.css")<fantasy.indexOf("navegacion.css"),"fantasy cascada intacta");
/* Offline: crear partida ya iba precacheada, sus piezas tambien;
   jugador sigue fuera del precache pero la portada lo precarga en
   idle con sus piezas y la poda las protege. */
const sw=read("sw.js");
const shell=sw.split("APP_SHELL = [")[1].split("];")[0];
for(const f of ["crear-partida.html","crear-partida.css","crear-partida.js"])
 assert.ok(shell.includes(`"./${f}"`),"precache "+f);
assert.ok(!shell.includes('"./jugador.html"'),"jugador fuera del precache");
const prot=sw.split("PROTECTED_PATHS")[1].split("]);")[0];
for(const f of ["jugador.css","jugador.js","fantasy.css"])
 assert.ok(prot.includes(`"./${f}"`),"poda protege "+f);
const index=read("index.html");
assert.ok(index.includes('<script defer src="./portada-arranque.js"></script>'),"portada carga arranque");
assert.ok(read("portada-arranque.js").includes('["jugador.css","style"]')&&read("portada-arranque.js").includes('["jugador.js","script"]'),"portada precarga piezas de jugador");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=103,"SW v103 o posterior");
/* Directo 10s y contador privado intactos: este frente no los toca. */
assert.ok(read("marcadores.js").includes("liveSoon?10000:60000"),"directo 10s intacto");
assert.ok(read("visitas.js").includes("PRIVADO"),"contador privado intacto");
console.log("perf-jugador-crear-partida-fantasy-css OK");
