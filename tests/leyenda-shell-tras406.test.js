const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const html=read("leyenda-mi-carrera.html");
assert(html.includes('<link rel="stylesheet" href="./accesibilidad.css"></head>'),"accesibilidad cierra el head");
assert(html.includes('<a class="pc-skip" href="#contenido">'),"salto al contenido");
assert(html.includes('<main class="wrap" id="contenido" tabindex="-1">'),"main enfocable");
assert(html.includes('<link rel="apple-touch-icon" href="./icon.svg">'),"apple touch icon");
assert(html.includes('https://pelotacaliente.es/icon.svg'),"og/twitter image");
assert(html.includes('<link rel="preload" as="script" href="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4">'),"preload Supabase");
assert(html.includes('<link rel="preload" as="script" href="./supabase-guard.js">'),"preload guarda");
for(const src of ["navegacion.js","cookie-consent.js","suscripcion-compartir.js","pwa-instalar.js"])
  assert.strictEqual(html.split(`<script defer src="./${src}"></script>`).length-1,1,src+" una vez con defer");
assert(html.includes('serviceWorker.register("./sw.js",{updateViaCache:"none"})'),"registro SW fresco");
assert(html.includes('id="pcDrawer"'),"drawer compartido");
const sw=read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=165,"SW v165 o posterior");
for(const f of ["leyenda-mi-carrera.html","leyenda-mi-carrera.css","leyenda-mi-carrera.js"])
  assert(sw.includes(`"./${f}"`),f+" protegido de la poda");
console.log("leyenda-shell-tras406 OK");
