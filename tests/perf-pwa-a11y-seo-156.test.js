/* Tanda rendimiento/PWA/accesibilidad/SEO tras PR #155 (SW v44):
   - Imagenes cross-origin (fotos/escudos) en cache propia solo con
     copia CORS real; host sin CORS: peticion original y no se
     reintenta el CORS en cada foto. Supabase nunca se intercepta
     (API, directo 10 s y contador de visitas intactos).
   - La 404 registra el SW: la primera visita por un enlace roto
     tambien instala PWA/cache offline.
   - color-scheme oscuro en la capa compartida (juegos/porra).
   - JSON-LD WebPage+Breadcrumb en Fantasy, Basket Arena, Modo
     Carrera, Equipos y Estadisticas de jugadores.
   Ejecutar: node tests/perf-pwa-a11y-seo-156.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 43,
  "SW v44 o posterior");
assert(sw.includes('IMG_CACHE = "pelota-caliente-img-v1"'), "cache de imagenes propia");
assert(sw.includes('request.destination === "image"'), "solo imagenes cross-origin");
assert(sw.includes('!url.hostname.endsWith(".supabase.co")'),
  "Supabase fuera de la cache de imagenes");
assert(sw.includes("key !== IMG_CACHE"), "activate conserva la cache de imagenes");
/* Frescura del directo y de los datos intacta tras la tanda. */
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"));
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"));
assert(sw.includes('if (request.method !== "GET") return;'),
  "POST (contador de visitas) sin interceptar");

const notFound = read("404.html");
assert(notFound.includes('navigator.serviceWorker.register(base+"sw.js",{updateViaCache:"none"})'),
  "la 404 registra el SW con la base resuelta");
assert(read("accesibilidad.css").includes(":root{color-scheme:dark}"),
  "color-scheme oscuro compartido");
assert((read("index.html")+read("portada.css")+read("portada.js")).includes('im.loading="lazy";im.decoding="async"'),
  "escudos de proximos partidos en lazy/async");

for (const page of ["fantasy.html", "basket-arena.html", "modo-carrera.html",
  "equipos.html", "estadisticas-jugadores.html"]) {
  const html = read(page);
  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(block, page + " sin JSON-LD");
  const data = JSON.parse(block[1]);
  const types = data["@graph"].map((node) => node["@type"]);
  assert.deepStrictEqual(types, ["WebPage", "BreadcrumbList"], page + " JSON-LD");
  assert(data["@graph"][0].url.endsWith("/" + page), page + " url JSON-LD");
  assert.strictEqual(data["@graph"][1].itemListElement[1].item,
    data["@graph"][0].url, page + " breadcrumb");
}

/* Comportamiento del SW con mocks. */
async function checkServiceWorker() {
  const listeners = {};
  const stores = new Map();
  const makeCache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const keyOf = (k) => (typeof k === "string"
      ? new URL(k, "https://example.test/pelota-caliente/").href
      : k.url);
    return {
      async match(k) { const r = map.get(keyOf(k)); return r && r.clone(); },
      async put(k, r) { map.set(keyOf(k), r); },
      async add(url) {
        map.set(keyOf(url), new Response("shell:" + url, { status: 200 }));
      },
      async keys() { return [...map.keys()].map((url) => ({ url })); },
      async delete(k) { return map.delete(keyOf(k)); },
    };
  };
  const calls = [];
  const sandbox = {
    console, URL, Request, Response, Promise, Set, Map, Date, JSON,
    setTimeout, clearTimeout,
    location: { origin: "https://example.test",
      href: "https://example.test/pelota-caliente/sw.js" },
    registration: {},
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
    caches: {
      open: async (name) => makeCache(name),
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
      match: async (k) => {
        for (const name of stores.keys()) {
          const hit = await makeCache(name).match(k);
          if (hit) return hit;
        }
        return undefined;
      },
    },
    fetch: async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      calls.push({ url, mode: init && init.mode });
      if (url.includes("upload.wikimedia.org")) {
        assert.strictEqual(init && init.mode, "cors", "copia CORS de la imagen");
        return new Response("foto", {
          status: 200, headers: { "Content-Type": "image/jpeg" },
        });
      }
      if (url.includes("sin-cors.example")) {
        if (init && init.mode === "cors") throw new Error("CORS bloqueado");
        return new Response("foto-original", { status: 200 });
      }
      if (url.includes("datos_marcadores.json")) {
        return new Response('{"partidos":[]}', {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error("offline: " + url);
    },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(sw, sandbox);

  const fire = (request) => {
    let responded = null;
    const waits = [];
    listeners.fetch({
      request,
      preloadResponse: null,
      respondWith(p) { responded = Promise.resolve(p); },
      waitUntil(p) { waits.push(Promise.resolve(p).catch(() => null)); },
    });
    return { responded, waits };
  };
  const req = (url, extra = {}) => ({
    url, method: "GET", mode: "no-cors", cache: "default", destination: "",
    headers: { has: () => false, get: () => null }, ...extra,
  });

  /* 1) Foto con CORS: baja una vez y la segunda visita sale de cache. */
  const foto = "https://upload.wikimedia.org/foto.jpg";
  let r = fire(req(foto, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto");
  r = fire(req(foto, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto");
  assert.strictEqual(calls.filter((c) => c.url === foto).length, 1,
    "segunda visita de la foto sin red");

  /* 2) Host sin CORS: fallback a la peticion original y el host se
        recuerda (la segunda foto no paga otro intento CORS). */
  const a = "https://sin-cors.example/a.jpg";
  const b = "https://sin-cors.example/b.jpg";
  r = fire(req(a, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto-original");
  r = fire(req(b, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto-original");
  assert.strictEqual(
    calls.filter((c) => c.url === b && c.mode === "cors").length, 0,
    "host sin CORS no se reintenta");

  /* 3) Supabase (API/directo/visitas) y POST: el SW no responde. */
  r = fire(req("https://dhqyayfjthubyauxfndv.supabase.co/storage/v1/foto.jpg",
    { destination: "image", mode: "cors" }));
  assert.strictEqual(r.responded, null, "imagen de Supabase sin interceptar");
  r = fire(req("https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/rpc/registrar_visita",
    { method: "POST", mode: "cors" }));
  assert.strictEqual(r.responded, null, "contador de visitas sin interceptar");

  /* 4) Marcadores sigue network-first: con copia en cache, la red manda. */
  const main = await sandbox.caches.open("pelota-caliente-v44");
  await main.put("https://example.test/pelota-caliente/datos_marcadores.json",
    new Response('{"partidos":["viejo"]}', { status: 200 }));
  r = fire(req("https://example.test/pelota-caliente/datos_marcadores.json",
    { mode: "cors" }));
  assert.strictEqual(await (await r.responded).text(), '{"partidos":[]}',
    "datos_marcadores network-first intacto");
}

checkServiceWorker()
  .then(() => console.log("perf-pwa-a11y-seo-156: OK"))
  .catch((error) => { console.error(error); process.exit(1); });
