const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
/* v105: resto de inline grandes a piezas cacheables verbatim.
   Portada: CSS en portada-inicio.css (tras portada.css, antes de
   navegacion) y portada-extra.css (tras accesibilidad.css, ultimo:
   cabecera/drawer/vista baloncesto ganan igual que los bloques
   tardios); scripts en portada-arranque.js clasico en el mismo
   punto (DOM de baloncesto/chat ya parseado, antes que los defer).
   Carrera: scripts de barra/inicio/landscape en
   modo-carrera-arranque.js clasico tras la barra inferior.
   Legales comparten legales.css; contacto/criterios su CSS, todos
   antes de accesibilidad.css como el inline. La 404 conserva su
   CSS inline: se sirve en rutas profundas y un href relativo
   apuntaria mal. */
const index=read("index.html");
assert.ok(Buffer.byteLength(index)<30000,"index ligero: "+Buffer.byteLength(index));
assert.ok(!/<style[\s>]/.test(index),"index sin style inline");
const order=["portada.css","portada-inicio.css","navegacion.css","barra-inferior.css","accesibilidad.css","portada-extra.css"];
for(let i=1;i<order.length;i++)assert.ok(index.indexOf(order[i-1])<index.indexOf(order[i]),"cascada "+order[i]);
assert.ok(index.includes('<script src="./portada-arranque.js"></script>'),"arranque clasico");
assert.ok(!index.includes('<script defer src="./portada-arranque.js">'),"arranque sin defer");
assert.ok(index.indexOf('data-basket-tab')<index.indexOf("portada-arranque.js"),"tabs en DOM antes del arranque");
assert.ok(index.indexOf('id="live-chat-launcher"')<index.indexOf("portada-arranque.js"),"chat en DOM antes");
for(const t of ["#account-profile-editor","content-visibility:auto",":focus-visible"])
 assert.ok(read("portada-inicio.css").includes(t),"inicio conserva "+t);
for(const t of ["body.vista-baloncesto","html{scroll-padding-top:136px}","#pcDrawerBtn{top:auto"])
 assert.ok(read("portada-extra.css").includes(t),"extra conserva "+t);
for(const t of ["pelota:need-supabase","MutationObserver","equipo.html","vista-baloncesto","data-basket-tab"])
 assert.ok(read("portada-arranque.js").includes(t),"arranque conserva "+t);
const modo=read("modo-carrera.html");
assert.ok(Buffer.byteLength(modo)<27000,"carrera ligera: "+Buffer.byteLength(modo));
assert.ok(modo.includes('<script src="./modo-carrera-arranque.js"></script>'),"carrera arranque clasico");
assert.ok(modo.indexOf('id="pcBottomNav"')<modo.indexOf("modo-carrera-arranque.js"),"barra en DOM antes");
assert.ok(modo.indexOf('data-pc-start')<modo.indexOf("modo-carrera-arranque.js"),"inicio en DOM antes");
for(const t of ["pcBottomNav","data-pc-start","pcLandscapeStatus","pc-portrait-ok"])
 assert.ok(read("modo-carrera-arranque.js").includes(t),"carrera arranque conserva "+t);
for(const [page,css] of [["aviso-legal.html","legales.css"],["politica-privacidad.html","legales.css"],["politica-cookies.html","legales.css"],["contacto.html","contacto.css"],["criterios-editoriales.html","criterios-editoriales.css"]]){
 const h=read(page);
 assert.ok(!/<style[\s>]/.test(h),page+" sin style inline");
 assert.ok(h.indexOf(css)<h.indexOf("accesibilidad.css"),page+" cascada intacta");
 assert.ok(read(css).length>1000,css+" con contenido");
}
assert.ok(/<style>/.test(read("404.html")),"404 conserva CSS inline (rutas profundas)");
const sw=read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=105,"SW v105+");
for(const p of ["portada-inicio.css","portada-extra.css","portada-arranque.js","legales.css","contacto.css","criterios-editoriales.css","modo-carrera-arranque.js"])
 assert.ok(sw.includes('"./'+p+'"'),"SW precache/protege "+p);
console.log("perf-portada-legales-carrera-arranque: OK");
