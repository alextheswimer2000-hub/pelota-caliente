const CACHE_NAME = "pelota-caliente-v40";
/* Precache minimo: solo la portada y lo imprescindible para abrirla sin red.
   El resto de paginas se guarda en cache al visitarlas (navegacion network-first),
   para no descargar juegos enteros en la primera visita desde el movil. */
const APP_SHELL = [
  "./",
  "./404.html",
  /* Marcadores es la segunda pagina de la casa (42 KB): precachearla
     hace que sin red abra marcadores de verdad y no la portada. Los
     juegos siguen fuera a proposito (130-460 KB cada uno). */
  "./marcadores.html",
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
  "./supabase-guard.js",
  /* El agente IA se carga en idle en las paginas principales: precachearlo
     (unos 8 KB entre JS y CSS) evita dos peticiones en cada visita. Los
     iconos PNG no entran: hoy son texto base64 (~189 KB entre los dos)
     y no deben ocupar cache hasta que sean PNG binario real; hasta
     entonces manifest/apple-touch/og apuntan al icon.svg valido. */
  "./agente-ia.js",
  "./agente-ia.css"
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
/* Ventanas de frescura sin red (segun la cabecera Date de la copia):
   - Datos lentos: si la copia tiene menos de 3 min no se refresca en
     segundo plano. Navegar portada -> marcadores pedia noticias.json
     (317 KB) dos veces seguidas; los bots publican cada ~15 min, asi
     que 3 min no se nota y ahorra red y bateria en cada salto.
   - Calendarios grandes (datos_deportivos 2,1 MB + espanol 339 KB):
     Calendario los pide en cada visita y Marcadores como respaldo.
     El JSON estatico se sincroniza cada hora y el directo de hoy lo
     corrige la Edge Function cada 10 s, asi que servir la copia de
     menos de 30 min sin bajar 2,4 MB es seguro. Marcadores y
     proximos NO entran: siguen network-first siempre. */
const SLOW_DATA_FRESH_MS = 3 * 60 * 1000;
const BIG_CALENDAR = new Set([
  "datos_deportivos.json",
  "datos_futbol_espanol.json"
]);
const BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000;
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
/* Clave sin query: equipo.html?id=1 e id=2 comparten el mismo HTML y no
   deben guardar dos copias de una pagina monolitica en cache. */
const cacheKeyFor = (url) => new Request(url.origin + url.pathname, { method: "GET" });
/* Poda de la cache runtime: sin limite, paginas/imagenes/JSON se quedan
   para siempre y el movil expulsa la cache entera por cuota, precache
   incluido. Se conserva app shell + datos y se borra lo mas antiguo
   (orden de insercion) hasta bajar del tope: al activar y cada 20
   guardados, no en cada uno. */
const MAX_CACHE_ENTRIES = 140;
const PROTECTED_PATHS = new Set([
  ...APP_SHELL.map((u) => new URL(u, self.location.href).pathname),
  ...[...DATA_FILES].map((f) => new URL("./" + f, self.location.href).pathname)
]);
let storesSinceTrim = 0;
async function trimCache() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    let excess = keys.length - MAX_CACHE_ENTRIES;
    if (excess <= 0) return;
    for (const key of keys) {
      if (excess <= 0) break;
      if (PROTECTED_PATHS.has(new URL(key.url).pathname)) continue;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function storeResponse(key, response) {
  /* Solo 200 completos: un 206 (rango) no se puede guardar y un 404 no
     debe sustituir a la copia buena. Si la cuota de cache se agota, el
     fallo al guardar no debe tumbar la respuesta que ya llego de red. */
  if (response && response.status === 200) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(key, response.clone());
      storesSinceTrim += 1;
      if (storesSinceTrim >= 20) { storesSinceTrim = 0; trimCache(); }
    } catch (error) { /* sin cache esta vez; la pagina sigue */ }
  }
  return response;
}
/* Edad de la copia en cache segun su cabecera Date (GitHub Pages la
   manda siempre). Sin Date parseable se considera vieja y se revalida. */
function cacheAgeMs(response) {
  const date = response && response.headers.get("date");
  const parsed = date ? Date.parse(date) : NaN;
  return Number.isFinite(parsed) ? Date.now() - parsed : Infinity;
}
/* Red primero con limite de espera: con cache se sirve la copia si la red
   tarda. Sin cache el limite NO abandona: antes, en una red lenta la
   primera visita a una pagina caia a la portada (y los datos a un 503)
   aunque la respuesta estuviera a punto de llegar. */
async function networkFirst(event, request, key, timeoutMs) {
  /* Navigation preload: el navegador ya lanzo la peticion de la pagina
     en paralelo al arranque del SW; reutilizarla quita ese arranque
     del camino critico de cada navegacion. Si no hay preload (o
     falla), se pide a red como siempre. */
  const network = (async () => {
    if (request.mode === "navigate" && event.preloadResponse) {
      const preloaded = await event.preloadResponse.catch(() => null);
      if (preloaded) return storeResponse(key, preloaded);
    }
    return fetch(request).then((response) => storeResponse(key, response));
  })();
  event.waitUntil(network.catch(() => null));
  const cached = await caches.match(key);
  let timer;
  const slow = new Promise((resolve) => {
    if (cached) timer = setTimeout(() => resolve(cached), timeoutMs);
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
    (async () => {
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.enable(); }
        catch (error) { /* sin preload se sigue igual */ }
      }
    })()
      .then(() => caches.keys())
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("pelota-caliente-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => trimCache())
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  /* only-if-cached fuera de same-origin lanza error en Chrome si el SW
     intenta responder: se deja pasar a la red/navegador. */
  if (request.cache === "only-if-cached" && request.mode !== "same-origin") return;
  /* Peticiones de rango (audio/video): directas a red, sin cache. */
  if (request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isDataFile(url.pathname)) {
    const key = cacheKeyFor(url);
    if (STALE_WHILE_REVALIDATE.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < SLOW_DATA_FRESH_MS) return cached;
        const refresh = fetch(request)
          .then((response) => storeResponse(key, response))
          .catch(() => null);
        event.waitUntil(refresh);
        return cached || (await refresh) || unavailableJson(url.pathname);
      })());
      return;
    }
    if (BIG_CALENDAR.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < BIG_CALENDAR_FRESH_MS) {
          return cached;
        }
        return networkFirst(event, request, key, 1500).catch(async () =>
          (await caches.match(key)) || unavailableJson(url.pathname)
        );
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
    const key = cacheKeyFor(url);
    event.respondWith(
      networkFirst(event, request, key, 1500).catch(async () =>
        (await caches.match(key)) ||
        (await caches.match("./")) ||
        Response.error()
      )
    );
    return;
  }
  /* Estaticos: copia en cache al instante. Antes se revalidaba TODO en
     cada visita (una peticion por CSS/JS/imagen aunque no hubiera
     cambiado nada); ahora solo se refresca si la copia pasa su ventana:
     imagenes y fuentes 7 dias, CSS/JS y resto 10 minutos (el max-age
     que ya manda GitHub Pages). Asi un icono reparado o un CSS nuevo
     entra solo, pero sin gastar datos ni bateria en cada carga. */
  event.respondWith((async () => {
    /* Clave sin query para assets conocidos: un ?v= distinto no debe
       guardar otra copia del mismo CSS/JS/imagen en cache. La ventana
       de frescura sigue mandando cuando se refresca de red. */
    const isAsset = /\.(?:css|js|json|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf)$/i.test(url.pathname);
    const key = isAsset ? cacheKeyFor(url) : request;
    const cached = await caches.match(key);
    const isMedia = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf)$/i.test(url.pathname);
    const freshMs = isMedia ? 7 * 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
    if (cached && cacheAgeMs(cached) < freshMs) return cached;
    const refresh = fetch(request)
      .then((response) => storeResponse(key, response))
      .catch(() => null);
    event.waitUntil(refresh);
    return cached || (await refresh) || Response.error();
  })());
});
