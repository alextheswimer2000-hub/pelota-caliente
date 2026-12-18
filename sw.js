const CACHE_NAME="pelota-caliente-v7";
const APP_SHELL=[
 "./",
 "./index.html",
 "./manifest.json",
 "./icon.svg",
 "./cookie-consent.js",
 "./community-points.js"
];
const DATA_FILES=new Set([
 "/noticias.json",
 "/datos_deportivos.json",
 "/datos_futbol_espanol.json",
 "/datos_clasificaciones.json",
 "/resumenes_editoriales.json"
]);
const cacheKeyFor=url=>new Request(url.origin+url.pathname,{method:"GET"});
async function storeResponse(cache,key,response){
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
 if(DATA_FILES.has(url.pathname)){
  const key=cacheKeyFor(url);
  event.respondWith((async()=>{
   try{return await storeResponse(key,key,await fetch(request))}
   catch(error){const cached=await caches.match(key);return cached||new Response(JSON.stringify({partidos:[],error:"Datos temporalmente no disponibles"}),{status:503,headers:{"Content-Type":"application/json"}})}
  })());
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith((async()=>{
   const cached=await caches.match(request);
   const update=fetch(request).then(response=>storeResponse(request,request,response)).catch(()=>null);
   if(cached){event.waitUntil(update);return cached}
   return await update||await caches.match("./index.html")||Response.error();
  })());
  return;
 }
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached){
   event.waitUntil(fetch(request).then(response=>storeResponse(request,request,response)).catch(()=>null));
   return cached;
  }
  return await storeResponse(request,request,await fetch(request));
 })());
});
