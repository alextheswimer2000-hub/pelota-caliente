/* Tanda rendimiento/PWA/accesibilidad/SEO tras PR #161 (SW v45):
   - Precache con cache:"reload": instalar/actualizar el SW tras un
     despliegue no precachea la portada rancia de la cache HTTP.
   - Fotos/escudos cross-origin: copia de mas de 7 dias se sirve al
     instante y se refresca en segundo plano; sin Date no se paga red.
   - Portada: el observador de imagenes no degrada a lazy la foto
     destacada eager/fetchpriority=high (LCP).
   - Marcadores: aria-live sale de la lista que se re-pinta cada 10 s
     y pasa al contador de partidos (solo cambia con el numero).
   - Fuentes de Basket/Fantasy con display=optional, como Modo
     Carrera: sin salto de layout al llegar la fuente.
   - JSON-LD WebPage+Breadcrumb en las 9 paginas que faltaban y
     titulo/meta dinamicos en las fichas de equipo y jugador.
   Ejecutar: node tests/perf-pwa-a11y-seo-162.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => { const base = fs.readFileSync(name, "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"]})[name]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v91: HTML+CSS+JS */

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 45,
  "SW v45 o posterior");
assert(sw.includes('cache: "reload"'), "precache saltando la cache HTTP");
assert(sw.includes("IMG_FRESH_MS = 7 * 24 * 60 * 60 * 1000"),
  "ventana de frescura de imagenes de 7 dias");
/* Frescura del directo y de los datos intacta tras la tanda. */
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"));
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"));
assert(sw.includes('if (request.method !== "GET") return;'),
  "POST (contador de visitas) sin interceptar");
assert(sw.includes('!url.hostname.endsWith(".supabase.co")'),
  "Supabase fuera de la cache de imagenes");

const index = (read("index.html")+read("portada.css")+read("portada.js")+read("portada-inicio.css")+read("portada-extra.css")+read("portada-arranque.js"));
assert(index.includes('img.loading==="eager"||img.fetchPriority==="high"'),
  "la foto destacada eager/high no se degrada a lazy");

const marcadores = read("marcadores.html");
assert(!marcadores.includes('id="matches" aria-live'),
  "la lista en directo no es region live (se re-pinta cada 10 s)");
assert(marcadores.includes(
  'id="match-count" role="status" aria-live="polite"'),
  "el contador de partidos anuncia solo cambios de numero");

for (const page of ["basket-arena.html", "fantasy.html", "modo-carrera.html"]) {
  const html = read(page);
  assert(!html.includes("display=swap"), page + " sin display=swap");
  assert(html.includes("display=optional"), page + " fuentes optional");
}

assert(read("accesibilidad.css").includes('input[type="range"]{min-height:44px}'),
  "deslizadores con objetivo tactil de 44px");

for (const page of ["equipo.html", "jugador.html", "contacto.html",
  "criterios-editoriales.html", "aviso-legal.html",
  "politica-privacidad.html", "politica-cookies.html",
  "estadisticas-editoriales.html", "salud-fuentes.html"]) {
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

assert(read("equipo.html").includes('document.title=club.name+" | Pelota Caliente"'),
  "ficha de equipo con titulo dinamico");
assert(read("jugador.js").includes("document.title=p.name+"),
  "ficha de jugador con titulo dinamico");

/* Comportamiento del SW con mocks (mismo arnes que la tanda 156). */
async function checkServiceWorker() {
  const listeners = {};
  const stores = new Map();
  const added = [];
  const makeCache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const keyOf = (k) => (typeof k === "string"
      ? new URL(k, "https://example.test/pelota-caliente/").href
      : k.url);
    return {
      async match(k) { const r = map.get(keyOf(k)); return r && r.clone(); },
      async put(k, r) { map.set(keyOf(k), r); },
      async add(request) {
        added.push(request);
        map.set(keyOf(request),
          new Response("shell:" + keyOf(request), { status: 200 }));
      },
      async keys() { return [...map.keys()].map((url) => ({ url })); },
      async delete(k) { return map.delete(keyOf(k)); },
    };
  };
  const calls = [];
  let fotoVersion = 0;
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
        fotoVersion += 1;
        /* La primera copia llega ya vieja (Date de hace 8 dias) para
           probar el refresco en segundo plano de la segunda visita;
           la refrescada llega con Date de ahora. */
        const date = fotoVersion === 1
          ? new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toUTCString()
          : new Date().toUTCString();
        return new Response("foto-v" + fotoVersion, {
          status: 200,
          headers: { "Content-Type": "image/jpeg", Date: date },
        });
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

  /* 1) Install: todo el app shell se precachea con cache reload. */
  let installWait = null;
  listeners.install({ waitUntil(p) { installWait = Promise.resolve(p); } });
  await installWait;
  assert(added.length >= 10, "app shell precacheado");
  assert(added.every((r) => r.cache === "reload"),
    "precache con cache reload (sin copia HTTP rancia)");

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

  /* 2) Foto vieja: segunda visita sirve la copia al instante y
        refresca en segundo plano; la tercera ya sirve la nueva y,
        con Date fresco, no paga mas red. */
  const foto = "https://upload.wikimedia.org/foto.jpg";
  let r = fire(req(foto, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto-v1");
  r = fire(req(foto, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto-v1",
    "copia vieja servida al instante");
  await Promise.all(r.waits);
  assert.strictEqual(calls.filter((c) => c.url === foto).length, 2,
    "refresco en segundo plano de la foto de mas de 7 dias");
  r = fire(req(foto, { destination: "image" }));
  assert.strictEqual(await (await r.responded).text(), "foto-v2",
    "tercera visita con la foto refrescada");
  await Promise.all(r.waits);
  assert.strictEqual(calls.filter((c) => c.url === foto).length, 2,
    "foto fresca sin red extra");

  /* 3) Supabase (API/directo/visitas) y POST: el SW no responde. */
  r = fire(req("https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/rpc/registrar_visita",
    { method: "POST", mode: "cors" }));
  assert.strictEqual(r.responded, null, "contador de visitas sin interceptar");

  /* 4) Marcadores sigue network-first: con copia en cache, la red manda. */
  const main = await sandbox.caches.open("pelota-caliente-v46");
  await main.put("https://example.test/pelota-caliente/datos_marcadores.json",
    new Response('{"partidos":["viejo"]}', { status: 200 }));
  r = fire(req("https://example.test/pelota-caliente/datos_marcadores.json",
    { mode: "cors" }));
  assert.strictEqual(await (await r.responded).text(), '{"partidos":[]}',
    "datos_marcadores network-first intacto");
}

checkServiceWorker()
  .then(() => console.log("perf-pwa-a11y-seo-162: OK"))
  .catch((error) => { console.error(error); process.exit(1); });
