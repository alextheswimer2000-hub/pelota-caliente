const CACHE_NAME = "pelota-caliente-v25";
/* Precache minimo: solo la portada y lo imprescindible para abrirla sin red.
   El resto de paginas se guarda en cache al visitarlas (navegacion network-first),
   para no descargar juegos enteros en la primera visita desde el movil. */
const APP_SHELL = [
  "./",
  "./404.html",
  "./offline.html",
  "./manifest.json",
  "./icon.svg",
  "./cookie-consent.js",
  "./accesibilidad.css",
  "./navegacion.css",
  "./barra-inferior.css",
  "./navegacion.js",
  "./cuenta.js",
  "./integraciones-futuras.js",
  "./community-points.js",
  "./community-rewards.js",
  "./supabase-guard.js"
];
const DATA_FILES = new Set([
  "noticias.json",
  "datos_deportivos.json",
  "datos_proximos.json",
  "datos_futbol_espanol.json",
  "datos_clasificaciones.json",
  "datos_marcadores.json",
  "datos_fichajes.json",
  "resumenes_editoriales.json",
  "cola_editorial.json"
]);
const isDataFile = (pathname) => DATA_FILES.has(pathname.split("/").pop());
/* Datos lentos: se sirve la copia en cache al instante y se refresca en
   segundo plano (stale-while-revalidate). Marcadores y proximos partidos
   siguen network-first para no mostrar resultados viejos. */
const STALE_WHILE_REVALIDATE = new Set([
  "noticias.json",
  "resumenes_editoriales.json",
  "datos_fichajes.json",
  "datos_clasificaciones.json",
  "cola_editorial.json"
]);
/* Cada JSON tiene una forma distinta: si no hay red ni cache, responder
   con la forma que la pagina espera evita errores en cadena y permite
   pintar el estado vacio en vez de romper la seccion. */
function unavailableJson(pathname) {
  const file = pathname.split("/").pop();
  const shapes = {
    "noticias.json": { noticias: [], total_noticias: 0 },
    "resumenes_editoriales.json": { resumenes: [] },
    "datos_fichajes.json": { noticias: [] },
    "datos_clasificaciones.json": { competiciones: [] },
    "cola_editorial.json": { noticias: [], total_pendientes: 0 }
  };
  const body = shapes[file] || { partidos: [] };
  return new Response(
    JSON.stringify({ ...body, error: "Datos temporalmente no disponibles" }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
}
const cacheKeyFor = (url) => new Request(url.origin + url.pathname, { method: "GET" });
async function storeResponse(key, response) {
  if (response && response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response.clone());
  }
  return response;
}
/* Red primero con limite de espera: con cache se sirve la copia si la red
   tarda; sin cache tampoco se espera para siempre en una red colgada. */
async function networkFirst(event, request, key, timeoutMs) {
  const network = fetch(request).then((response) => storeResponse(key, response));
  event.waitUntil(network.catch(() => null));
  const cached = await caches.match(key);
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(cached || null), timeoutMs);
  });
  try {
    const winner = await Promise.race([network, slow]);
    if (winner) return winner;
    throw new Error("network-timeout");
  } catch (error) {
    if (cached) return cached;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
self.addEventListener("install", (event) => {
  /* allSettled: un archivo que falle no debe tumbar toda la instalacion. */
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(APP_SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("pelota-caliente-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isDataFile(url.pathname)) {
    const key = cacheKeyFor(url);
    if (STALE_WHILE_REVALIDATE.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        const refresh = fetch(request)
          .then((response) => storeResponse(key, response))
          .catch(() => null);
        event.waitUntil(refresh);
        return cached || (await refresh) || unavailableJson(url.pathname);
      })());
      return;
    }
    event.respondWith(
      networkFirst(event, request, key, 1500).catch(async () => {
        const cached = await caches.match(key);
        return cached || unavailableJson(url.pathname);
      })
    );
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(
      networkFirst(event, request, request, 2000).catch(async () =>
        (await caches.match(request)) ||
        (await caches.match("./offline.html")) ||
        (await caches.match("./")) ||
        Response.error()
      )
    );
    return;
  }
  const refresh = fetch(request)
    .then((response) => storeResponse(request, response))
    .catch(() => null);
  event.waitUntil(refresh);
  event.respondWith((async () => {
    const cached = await caches.match(request);
    return cached || (await refresh) || Response.error();
  })());
});
