/* v164: Quiz pausa el temporizador con la pestaña oculta. v163: Quiz dificultad progresiva + modo escudos. v162: Carrera resto pestañas scroll propio >=700px. v161: Quiz de fútbol nuevo (Fantasy sigue visible). v160: Modo Carrera overview tumbado con scroll propio del feed
   y once fijo (antes el final del feed quedaba recortado). v159: preconnect a hosts de imagen (foto destacada y escudos
   no-cors) en portada/marcadores/calendario. v158: noticias network-first. La app instalada servia noticias.json
   de hace 51 h (stale-while-revalidate pintaba la copia vieja y el
   refresco en segundo plano no se veia hasta la siguiente carga).
   Ahora Ultima hora pide red primero con respaldo en cache si tarda
   o falla; la sesion no se toca (vive fuera de Cache Storage). */
const CACHE_NAME = "pelota-caliente-v165";
/* Precache minimo: solo la portada y lo imprescindible para abrirla sin red.
   El resto de paginas se guarda en cache al visitarlas (navegacion network-first),
   para no descargar juegos enteros en la primera visita desde el movil. */
const APP_SHELL = [
  "./",
  /* Piezas de la portada (v91): sin ellas la portada precacheada
     abria sin estilos ni script tras la primera visita. */
  "./portada.css",
  "./portada-inicio.css",
  "./portada-extra.css",
  "./portada.js",
  "./portada-arranque.js",
  "./404.html",
  /* Marcadores es la segunda pagina de la casa (42 KB): precachearla
     hace que sin red abra marcadores de verdad y no la portada. Los
     juegos siguen fuera a proposito (130-460 KB cada uno). */
  "./marcadores.html",
  "./marcadores.css",
  "./marcadores.js",
  /* Estadisticas es pestaña de la barra inferior: precachearla (13 KB)
     hace que sin red abra de verdad. Juegos/Carrera siguen fuera. */
  "./estadisticas.html",
  "./estadisticas.css",
  "./estadisticas.js",
  /* Pestanas de la barra inferior que faltaban (20+26 KB): sin red
     abrian la portada en vez de su pagina. Carrera sigue fuera
     (460 KB); se guarda al visitarla. */
  "./clasificaciones.html",
  "./clasificaciones.css",
  "./clasificaciones.js",
  "./juegos.html",
  "./juegos.css",
  "./juegos.js",
  /* Porra es shortcut del manifest (27 KB): sin red el acceso directo
     de la app instalada abria la 404 en vez de la porra. */
  "./porra.html",
  "./porra.css",
  "./porra.js",
  /* Calendario (43 KB) es pagina principal enlazada desde portada y
     marcadores: sin precache, sin red y sin visita previa abria la
     404. Los JSON grandes siguen fuera (ventana fresca del SW). */
  "./calendario.html",
  "./calendario.css",
  "./calendario.js",
  /* Equipos (19 KB) es el hub de busqueda enlazado desde
     estadisticas y la cabecera: sin precache, sin red y sin visita
     previa abria la 404. Equipo (61 KB) y jugador (28 KB) no
     entran: la portada los precarga en idle (ver index.html). */
  "./equipos.html",
  "./equipos.css",
  "./equipos.js",
  /* Crear partida (22 KB) es el paso siguiente a la pantalla de
     inicio de Modo Carrera y Estadisticas de jugadores (27 KB) cuelga
     de la pestana Estadisticas precacheada: sin red y sin visita
     previa ambas abrian la 404. Los juegos monoliticos (130-475 KB)
     siguen fuera; se guardan al visitarlos. */
  "./crear-partida.html",
  "./crear-partida.css",
  "./crear-partida.js",
  "./carrera-identidad.js",
  "./estadisticas-jugadores.html",
  "./estadisticas-jugadores.css",
  "./estadisticas-jugadores.js",
  /* Legales del pie de todas las paginas (8+11+8 KB): sin red y sin
     visita previa el aviso legal/privacidad/cookies abrian la 404. */
  "./legales.css",
  "./aviso-legal.html",
  "./politica-privacidad.html",
  "./politica-cookies.html",
  /* Informacion enlazada desde pie y portada (8+8+11+12 KB):
     contacto, criterios, salud de fuentes y estadisticas
     editoriales sin red y sin visita previa abrian la 404,
     igual que las legales antes de la v83. */
  "./contacto.html",
  "./contacto.css",
  "./criterios-editoriales.html",
  "./criterios-editoriales.css",
  "./salud-fuentes.html",
  "./salud-fuentes.css",
  "./salud-fuentes.js",
  "./estadisticas-editoriales.html",
  "./estadisticas-editoriales.css",
  "./estadisticas-editoriales.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-maskable.svg",
  "./cookie-consent.js",
  "./visitas.js",
  "./accesibilidad.css",
  "./navegacion.css",
  "./barra-inferior.css",
  "./navegacion.js",
  "./cuenta.js",
  "./suscripcion-compartir.js",
  "./pwa-instalar.js",
  "./community-points.js",
  "./supabase-guard.js",
  "./agente-ia.js",
  "./agente-ia.css"
];
/* Nucleo offline: sin estas piezas la app instalada no abre sin
   red. Si una actualizacion no consigue precachearlas (red que se
   cae a mitad) y ya habia una version anterior, se aborta la
   instalacion y la anterior sigue controlando: antes se hacia
   skipWaiting igual y activate borraba la cache buena, dejando la
   PWA sin offline hasta la siguiente visita con red. */
const CORE_SHELL = [
  "./",
  "./404.html",
  "./manifest.json",
  "./accesibilidad.css",
  "./navegacion.css",
  "./navegacion.js"
];
/* CDN y fuentes de terceros con URL versionada/inmutable: Supabase JS y
   Chart.js (jsDelivr, cache-control immutable de 1 ano) y los woff2 de
   Google Fonts. Hasta la v39 el SW dejaba pasar todo lo cross-origin:
   en cada visita se dependia solo de la cache HTTP (que el movil puede
   expulsar) y sin red esas librerias no existian aunque la pagina si
   estuviera precacheada. Cache propia, separada de la principal, para
   que la poda de paginas/datos no la toque ni al reves; sobrevive a
   los cambios de version del SW (ver activate). Solo esta lista de
   hosts: la API de Supabase (datos/sesion) NUNCA se cachea.
   Los <script> de CDN van sin crossorigin, asi que su respuesta seria
   opaca (status 0, con relleno de cuota enorme en Chrome): se pide la
   copia CORS (jsDelivr y Google Fonts mandan ACAO:*) y se guarda esa.
   Si la copia CORS falla o no es 200, se repite la peticion original
   tal cual: nunca peor que sin SW. */
const CDN_CACHE = "pelota-caliente-cdn-v1";
const CDN_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "fonts.gstatic.com"
]);
/* El CSS de Google Fonts no es inmutable (cambia segun navegador y
   pesos pedidos): stale-while-revalidate, copia al instante y refresco
   en segundo plano. Los woff2 que referencia si son inmutables. */
const CDN_SWR_HOSTS = new Set(["fonts.googleapis.com"]);
const MAX_CDN_ENTRIES = 48;
let cdnStoresSinceTrim = 0;
async function trimCdnCache() {
  try {
    const cache = await caches.open(CDN_CACHE);
    const keys = await cache.keys();
    let excess = keys.length - MAX_CDN_ENTRIES;
    for (const key of keys) {
      if (excess <= 0) break;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function fetchAndStoreCdn(request) {
  const response = await fetch(request.url, {
    mode: "cors",
    credentials: "omit"
  });
  if (!response || response.status !== 200) return null;
  try {
    const cache = await caches.open(CDN_CACHE);
    await cache.put(request.url, response.clone());
    cdnStoresSinceTrim += 1;
    if (cdnStoresSinceTrim >= 10) { cdnStoresSinceTrim = 0; trimCdnCache(); }
  } catch (error) { /* sin cache esta vez; la respuesta sigue */ }
  return response;
}
async function cdnResponse(event, request, staleWhileRevalidate) {
  const cache = await caches.open(CDN_CACHE);
  const cached = await cache.match(request.url);
  if (cached && !staleWhileRevalidate) return cached;
  const refresh = fetchAndStoreCdn(request).catch(() => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const fresh = await refresh;
  if (fresh) return fresh;
  /* La copia CORS no llego (red caida u host sin ACAO): peticion
     original, con su modo y credenciales, como antes de la v40. */
  return fetch(request);
}
/* Imagenes de terceros (fotos de noticias y escudos): hasta la v43 el
   SW las dejaba pasar y cada visita dependia solo de la cache HTTP,
   que el movil expulsa con facilidad. Se cachean SOLO si el host
   responde CORS (copia legible, sin relleno de cuota opaco): se pide
   la copia CORS sin referrer (como ya hacen las fotos de noticias) y
   si el host no da CORS o no devuelve una imagen, se repite la
   peticion original tal cual y ese host se recuerda durante la vida
   del SW para no pagar el intento fallido en cada foto. Cache propia
   con tope, separada de la principal y de la CDN; sobrevive a los
   cambios de version (ver activate). Supabase queda fuera siempre:
   ni API, ni directo, ni contador de visitas se interceptan. */
const IMG_CACHE = "pelota-caliente-img-v1";
const MAX_IMG_ENTRIES = 80;
/* Foto/escudo con mas de 7 dias en cache: se sirve al instante y se
   refresca en segundo plano (un escudo puede cambiar de URL de
   destino sin cambiar la suya). Sin cabecera Date parseable no se
   refresca: no se paga red por una edad que no se puede probar. */
const IMG_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
const noCorsImgHosts = new Set();
let imgStoresSinceTrim = 0;
async function trimImgCache() {
  try {
    const cache = await caches.open(IMG_CACHE);
    const keys = await cache.keys();
    let excess = keys.length - MAX_IMG_ENTRIES;
    for (const key of keys) {
      if (excess <= 0) break;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function fetchCorsImage(url) {
  try {
    const response = await fetch(url.href, {
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
    const type = response.headers.get("content-type") || "";
    if (response.status !== 200 || !type.startsWith("image/")) {
      noCorsImgHosts.add(url.hostname);
      return null;
    }
    try {
      const cache = await caches.open(IMG_CACHE);
      await cache.put(url.href, response.clone());
      imgStoresSinceTrim += 1;
      if (imgStoresSinceTrim >= 10) { imgStoresSinceTrim = 0; trimImgCache(); }
    } catch (error) { /* sin cache esta vez; la imagen sigue */ }
    return response;
  } catch (error) {
    noCorsImgHosts.add(url.hostname);
    return null;
  }
}
async function crossOriginImage(event, request, url) {
  const cache = await caches.open(IMG_CACHE);
  const cached = await cache.match(url.href);
  if (cached) {
    const stored = Date.parse(cached.headers.get("date") || "");
    if (Number.isFinite(stored) && Date.now() - stored > IMG_FRESH_MS &&
        !noCorsImgHosts.has(url.hostname)) {
      event.waitUntil(fetchCorsImage(url).catch(() => null));
    }
    return cached;
  }
  if (noCorsImgHosts.has(url.hostname)) return fetch(request);
  const fresh = await fetchCorsImage(url);
  if (fresh) return fresh;
  return fetch(request);
}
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
  "resumenes_editoriales.json",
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
  /* Fichas precargadas en idle desde la portada: la poda no debe
     tirarlas, son el destino offline de escudos y nombres. */
  ...["./equipo.html", "./jugador.html"].map(
    (u) => new URL(u, self.location.href).pathname),
  /* Juegos monoliticos ya visitados y portada por su nombre: la
     poda (140 entradas, lo mas antiguo primero) podia expulsar
     Modo Carrera (509 KB) tras unas cuantas fotos/noticias y la
     siguiente visita en movil lo bajaba entero otra vez, o sin
     red abria la 404. Protegidos una vez guardados; el precache
     no los incluye, la primera visita sigue sin pagarlos. */
  ...["./index.html", "./modo-carrera.html", "./fantasy.html",
    "./basket-arena.html",
    /* Piezas de Modo Carrera partido (v87): proteger el HTML sin
       su CSS/JS dejaria sin red un Carrera roto; se guardan al
       visitarlo y la poda no las expulsa. */
    "./modo-carrera.css", "./modo-carrera-hub.css",
    "./carrera-musica-entrenamiento.js", "./modo-carrera.js",
    "./modo-carrera-arranque.js",
    "./portada.css", "./portada.js", "./basket-arena.css",
    "./basket-arena.js", "./fantasy.css", "./fantasy.js",
    "./quiz.html", "./quiz.css", "./quiz.js",
    "./leyenda-mi-carrera.html", "./leyenda-mi-carrera.css",
    "./leyenda-mi-carrera.js",
    "./equipo.css", "./equipo.js",
    "./jugador.css", "./jugador.js",
    /* Recompensas: fuera del precache (necesita Supabase), pero
       juegos.html precacheada lo carga con defer y la portada en
       idle; una vez guardado, la poda no lo expulsa. */
    "./community-rewards.js"].map(
    (u) => new URL(u, self.location.href).pathname),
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
    /* Red que responde error (404/5xx de un despliegue a medias o
       de GitHub Pages) no debe tapar la copia buena: navegacion y
       datos sirven la guardada. Sin copia, el error se devuelve
       tal cual para que la pagina pinte su estado vacio/404. */
    if (winner && !winner.ok && cached) return cached;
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
  /* allSettled: un archivo que falle no debe tumbar toda la instalacion.
     cache:"reload" salta la cache HTTP (GitHub Pages manda max-age=600):
     sin esto, instalar/actualizar el SW justo tras un despliegue podia
     precachear la portada de hace 10 minutos como si fuera la nueva. */
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        /* priority:"low": el precache (~703 KB, 65 entradas) no debe competir en
           la primera visita con noticias/marcadores ni con las fotos
           de la primera pantalla; donde no se soporta, se ignora. */
        const add = (url) => cache.add(new Request(
          new URL(url, self.location.href),
          { cache: "reload", priority: "low" }));
        let pending = APP_SHELL;
        for (let attempt = 0; attempt < 2 && pending.length; attempt += 1) {
          const results = await Promise.allSettled(pending.map(add));
          pending = pending.filter((_, i) => results[i].status === "rejected");
        }
        /* Un fallo suelto no tumba la instalacion, salvo que sea del
           nucleo offline y ya exista una version anterior con su
           cache: entonces se aborta (throw) y la anterior sigue
           mandando con su offline intacto; el navegador reintentara
           la actualizacion en la siguiente visita con red. En la
           primera instalacion no hay nada que preservar y se sigue
           con lo que haya llegado. */
        const coreFailed = pending.filter((u) => CORE_SHELL.includes(u));
        if (coreFailed.length) {
          const keys = await caches.keys();
          const hadPrevious = keys.some((key) =>
            key.startsWith("pelota-caliente-") && key !== CACHE_NAME &&
            key !== CDN_CACHE && key !== IMG_CACHE);
          if (hadPrevious) {
            throw new Error("precache nucleo incompleto: " +
              coreFailed.join(","));
          }
        }
      })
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
      .then(async () => {
        /* No borrar las caches anteriores si la nueva no tiene el
           nucleo offline (instalacion parcial): caches.match busca
           en todas y la copia anterior sigue sirviendo sin red. */
        const cache = await caches.open(CACHE_NAME);
        const core = await Promise.all(CORE_SHELL.map((u) =>
          cache.match(new URL(u, self.location.href))));
        if (core.some((hit) => !hit)) return;
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith("pelota-caliente-") &&
            key !== CACHE_NAME && key !== CDN_CACHE &&
            key !== IMG_CACHE)
            .map((key) => caches.delete(key))
        );
      })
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
  if (url.origin !== self.location.origin) {
    if (CDN_HOSTS.has(url.hostname)) {
      event.respondWith(cdnResponse(event, request, false));
    } else if (CDN_SWR_HOSTS.has(url.hostname)) {
      event.respondWith(cdnResponse(event, request, true));
    } else if (request.destination === "image" &&
        !url.hostname.endsWith(".supabase.co")) {
      event.respondWith(crossOriginImage(event, request, url));
    }
    return;
  }
  if (isDataFile(url.pathname)) {
    const key = cacheKeyFor(url);
    if (STALE_WHILE_REVALIDATE.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < SLOW_DATA_FRESH_MS) return cached;
        const refresh = fetch(request, { priority: "low" })
          .then((response) => storeResponse(key, response))
          .catch(() => null);
        event.waitUntil(refresh);
        if (cached) return cached;
        const fresh = await refresh;
        return (fresh && fresh.ok) ? fresh : unavailableJson(url.pathname);
      })());
      return;
    }
    if (BIG_CALENDAR.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < BIG_CALENDAR_FRESH_MS) {
          return cached;
        }
        return networkFirst(event, request, key, 1000).catch(async () =>
          (await caches.match(key)) || unavailableJson(url.pathname)
        );
      })());
      return;
    }
    event.respondWith(
      networkFirst(event, request, key, 1000).catch(async () => {
        const cached = await caches.match(key);
        return cached || unavailableJson(url.pathname);
      })
    );
    return;
  }
  if (request.mode === "navigate") {
    const key = cacheKeyFor(url);
    event.respondWith(
      networkFirst(event, request, key, 1000).catch(async () =>
        (await caches.match(key)) ||
        /* Sin red y pagina nunca visitada: la 404 precacheada (con
           enlaces a portada/marcadores/juegos) en vez de servir la
           portada bajo la URL pedida, que parecia que el enlace
           llevaba a otro sitio. La portada queda de ultimo recurso
           si ni la 404 estuviera en cache. */
        (await caches.match("./404.html")) ||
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
    const refresh = fetch(request, { priority: "low" })
      .then((response) => storeResponse(key, response))
      .catch(() => null);
    event.waitUntil(refresh);
    return cached || (await refresh) || Response.error();
  })());
});
