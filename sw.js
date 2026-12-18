const CACHE_NAME="pelota-caliente-v6";
const APP_SHELL=["./","./index.html","./manifest.json","./icon.svg","./noticias.json","./datos_deportivos.json","./datos_clasificaciones.json","./datos_futbol_espanol.json","./contacto.html","./criterios-editoriales.html","./salud-fuentes.html","./estadisticas-editoriales.html","./juegos.html","./basket-arena.html","./equipos.html","./jugador.html","./calendario.html","./clasificaciones.html","./fantasy.html","./modo-carrera.html","./community-points.js","./cookie-consent.js","./aviso-legal.html","./politica-privacidad.html","./politica-cookies.html"];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("pelota-caliente-")&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(url.pathname.endsWith("/noticias.json")||url.pathname.endsWith("/datos_deportivos.json")){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
   return response;
  }).catch(()=>caches.match(request).then(cached=>cached||new Response("[]",{headers:{"Content-Type":"application/json"}}))));
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
   return response;
  }).catch(()=>caches.match(request).then(cached=>cached||caches.match("./index.html"))));
  return;
 }
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
  if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
  return response;
 })));
});