const CACHE_NAME="pelota-caliente-v17";
/* Precache minimo: solo la portada y lo imprescindible para abrirla sin red.
   El resto de paginas se guarda en cache al visitarlas (navegacion network-first),
   para no descargar juegos enteros en la primera visita desde el movil. */
const APP_SHELL=[
 "./",
 "./index.html",
 "./manifest.json",
 "./icon.svg",
 "./cookie-consent.js",
 "./accesibilidad.css"
];
const DATA_FILES=new Set([
 "noticias.json",
 "datos_deportivos.json",
 "datos_proximos.json",
 "datos_futbol_espanol.json",
 "datos_clasificaciones.json",
 "datos_marcadores.json",
 "datos_fichajes.json",
 "resumenes_editoriales.json"
]);
const isDataFile=pathname=>DATA_FILES.has(pathname.split("/").pop());
const cacheKeyFor=url=>new Request(url.origin+url.pathname,{method:"GET"});
async function storeResponse(key,response){
 if(response&&response.ok){const cache=await caches.open(CACHE_NAME);await cache.put(key,response.clone())}
 return response;
}
/* Red primero, pero si tarda mas que el limite y hay copia en cache se sirve
   la copia al instante y la red sigue actualizandola en segundo plano. */
async function networkFirst(event,request,key,timeoutMs){
 const network=fetch(request).then(response=>storeResponse(key,response));
 event.waitUntil(network.catch(()=>null));
 const cached=await caches.match(key);
 if(!cached)return network;
 let timer;
 const slow=new Promise(resolve=>{timer=setTimeout(()=>resolve(cached),timeoutMs)});
 try{return await Promise.race([network,slow])}
 catch(error){return cached}
 finally{clearTimeout(timer)}
}
self.addEventListener("install",event=>{
 /* allSettled: un archivo que falle no debe tumbar toda la instalacion. */
 event.waitUntil(caches.open(CACHE_NAME)
  .then(cache=>Promise.allSettled(APP_SHELL.map(url=>cache.add(url))))
  .then(()=>self.skipWaiting()));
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
 if(isDataFile(url.pathname)){
  const key=cacheKeyFor(url);
  event.respondWith(networkFirst(event,request,key,2500).catch(async()=>{
   const cached=await caches.match(key);
   return cached||new Response(JSON.stringify({partidos:[],error:"Datos temporalmente no disponibles"}),{status:503,headers:{"Content-Type":"application/json"}});
  }));
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith(networkFirst(event,request,request,3000).catch(async()=>
   await caches.match(request)||await caches.match("./index.html")||Response.error()));
  return;
 }
 const refresh=fetch(request).then(response=>storeResponse(request,response)).catch(()=>null);
 event.waitUntil(refresh);
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  return cached||await refresh||Response.error();
 })());
});
