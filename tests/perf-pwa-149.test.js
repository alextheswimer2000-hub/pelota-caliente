/* Tanda rendimiento/PWA tras PR #148 (SW v40):
   - CDN versionado (Supabase JS/Chart.js en jsDelivr) y woff2 de Google
     Fonts en cache propia del SW (cache-first, copia CORS para no
     guardar respuestas opacas con relleno de cuota); el CSS de Google
     Fonts en stale-while-revalidate. La API de Supabase no se toca.
   - Sin red y pagina nunca visitada: 404 precacheada en vez de servir
     la portada bajo la URL pedida.
   - Enlaces _blank sin aria-label anuncian la pestana nueva.
   Ejecutar: node tests/perf-pwa-149.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 40,
  "SW v40 o posterior");
assert(sw.includes('CDN_CACHE = "pelota-caliente-cdn-v1"'), "cache CDN propia");
assert(sw.includes('"cdn.jsdelivr.net"') && sw.includes('"fonts.gstatic.com"'),
  "hosts CDN inmutables en la lista");
assert(sw.includes('"fonts.googleapis.com"'), "CSS de fuentes en SWR");
assert(!/CDN_HOSTS[\s\S]{0,200}supabase\.co/.test(sw),
  "la API de Supabase nunca entra en la cache CDN");
assert(sw.includes('mode: "cors"'), "copia CORS, no opaca");
assert(sw.includes("key !== CDN_CACHE"),
  "activate conserva la cache CDN entre versiones");
assert(sw.includes('caches.match("./404.html")'),
  "404 offline antes que portada");
/* Frescura del directo intacta tras la tanda. */
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"));
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"));

const nav = read("navegacion.js");
assert(nav.includes("text.slice(0, 120)"),
  "aria-label de pestana nueva desde el texto visible");
const css = read("accesibilidad.css");
for (const m of ["input:-webkit-autofill", "forced-colors:active",
  "overflow-wrap:anywhere"]) {
  assert(css.includes(m), "accesibilidad.css sin " + m);
}
assert.strictEqual(css.split("{").length, css.split("}").length,
  "llaves CSS desequilibradas");

/* Comportamiento del SW con mocks: CDN cache-first, API intacta,
   navegacion offline a pagina no visitada sirve la 404. */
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
  let networkCalls = [];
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
      networkCalls.push(url);
      if (url.includes("cdn.jsdelivr.net")) {
        assert.strictEqual(init && init.mode, "cors",
          "el CDN se pide en modo CORS");
        return new Response("supabase-lib", { status: 200 });
      }
      throw new Error("offline");
    },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(sw, sandbox);
  assert.strictEqual(typeof listeners.fetch, "function", "handler fetch");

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
    url, method: "GET", mode: "no-cors", cache: "default",
    headers: { has: () => false, get: () => null }, ...extra,
  });

  /* 1) Primera visita: CDN baja de red y queda guardado. */
  const cdn = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";
  let r = fire(req(cdn));
  assert.strictEqual(await (await r.responded).text(), "supabase-lib");
  assert.strictEqual(networkCalls.length, 1);

  /* 2) Segunda visita: cache-first, cero red. */
  r = fire(req(cdn));
  assert.strictEqual(await (await r.responded).text(), "supabase-lib");
  assert.strictEqual(networkCalls.length, 1, "CDN servido de cache");

  /* 3) API de Supabase: el SW no responde (pasa a red tal cual). */
  r = fire(req("https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/x",
    { mode: "cors" }));
  assert.strictEqual(r.responded, null, "API de Supabase sin interceptar");

  /* 4) Navegacion offline a pagina nunca visitada: 404 precacheada,
        no la portada. Se siembra la cache principal como el install. */
  const main = await sandbox.caches.open("pelota-caliente-v40");
  await main.put("https://example.test/pelota-caliente/404.html",
    new Response("pagina-404", { status: 200 }));
  await main.put("https://example.test/pelota-caliente/",
    new Response("portada", { status: 200 }));
  r = fire(req("https://example.test/pelota-caliente/nunca-vista.html",
    { mode: "navigate" }));
  assert.strictEqual(await (await r.responded).text(), "pagina-404",
    "offline sin visita previa sirve la 404");
}

checkServiceWorker()
  .then(() => console.log("perf-pwa-149: OK"))
  .catch((error) => { console.error(error); process.exit(1); });
