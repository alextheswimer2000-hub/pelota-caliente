const CACHE_NAME="pelota-caliente-v10";
const APP_SHELL=[
 "./",
 "./index.html",
 "./manifest.json",
 "./icon.svg",
 "./cookie-consent.js",
 "./community-points.js",
 "./juegos.html",
 "./basket-arena.html",
 "./fantasy.html",
 "./marcadores.html",
 "./clasificaciones.html"
];
const DATA_FILES=new Set([
 "/noticias.json",
 "/datos_deportivos.json",
 "/datos_proximos.json",
 "/datos_futbol_espanol.json",
 "/datos_clasificaciones.json",
 "/resumenes_editoriales.json"
]);
const scopePath=new URL(self.registration.scope).pathname;
const appPathFor=url=>{
 const path=url.pathname;
 if(!path.startsWith(scopePath))return path;
 return "/"+path.slice(scopePath.length);
};
const cacheKeyFor=url=>new Request(url.origin+url.pathname,{method:"GET"});
const isPartitionedData=path=>/^\/datos\/partidos\/(?:football-data|bdfutbol)\/(?:index|\d{4}-\d{2}-\d{2})\.json$/.test(path);
async function storeResponse(key,response){
 if(response&&response.ok){const cache=await caches.open(CACHE_NAME);await cache.put(key,response.clone())}
 return response;
}
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(
  keys.filter(key=>key.startsWith("pelota-caliente-")&&key!==CACHE_NAME).map(key=>caches.delete(key))
 )).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(DATA_FILES.has(appPathFor(url))||isPartitionedData(appPathFor(url))){
  const key=cacheKeyFor(url);
  event.respondWith((async()=>{
   try{return await storeResponse(key,await fetch(request))}
   catch(error){const cached=await caches.match(key);return cached||new Response(JSON.stringify({partidos:[],error:"Datos temporalmente no disponibles"}),{status:503,headers:{"Content-Type":"application/json"}})}
  })());
  return;
 }
 if(request.mode==="navigate"){
  const update=fetch(request).then(response=>storeResponse(request,response)).catch(()=>null);
  event.waitUntil(update);
  event.respondWith((async()=>{
   const cached=await caches.match(request);
   return cached||await update||await caches.match("./index.html")||Response.error();
  })());
  return;
 }
 const refresh=fetch(request).then(response=>storeResponse(request,response)).catch(()=>null);
 event.waitUntil(refresh);
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  return cached||await refresh||Response.error();
 })());
});
