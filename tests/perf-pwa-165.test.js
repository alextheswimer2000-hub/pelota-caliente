/* Tanda rendimiento/PWA tras PR #164 (SW v47):
   - Arreglo de los 2 tests que fallaban tras #163: el JSON-LD de las
     9 paginas nuevas quedo DESPUES de accesibilidad.css y rompia la
     invariante de que la capa de accesibilidad es la ultima hoja del
     head (gana la cascada). Ahora el JSON-LD va antes y la hoja
     vuelve a cerrar el head en las 21 paginas.
   - Anonimo sin sesion: community-points.js ya no descarga
     supabase-js (~100 KB) tras el idle solo para pintar 0 puntos, y
     cuenta.js ya no lo carga a los 20 s en la portada anonima. Con
     sesion guardada, enlace de acceso en el hash, libreria ya en la
     pagina o peticion explicita (pelota:need-supabase) el arranque
     es el de siempre; un login en otra pestana despierta el
     monedero por el evento storage.
   - SW v47: el precache reintenta una vez solo las piezas que
     fallaron al instalar (red movil que parpadea), sin tumbar la
     instalacion si aun asi no llegan.
   Ejecutar: node tests/perf-pwa-165.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

/* 1) accesibilidad.css cierra el head en todas las paginas y el
      JSON-LD de las 9 de la #163 sigue presente y valido. */
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
assert(pages.length >= 21, "se esperaban al menos 21 paginas");
for (const page of pages) {
  // Portada: portada-extra.css tras accesibilidad.css (v105, bloques
  // tardios que deben ganar); resto: accesibilidad.css ultima.
  const cierre = page === "index.html"
    ? /accesibilidad\.css"><link rel="stylesheet" href="\.\/portada-extra\.css">\s*<\/head>/
    : '<link rel="stylesheet" href="./accesibilidad.css"></head>';
  assert(cierre.test ? cierre.test(read(page)) : read(page).includes(cierre),
    page + ": accesibilidad.css debe cerrar el head (portada con portada-extra.css detras)");
}
for (const page of ["equipo.html", "jugador.html", "contacto.html",
  "criterios-editoriales.html", "aviso-legal.html",
  "politica-privacidad.html", "politica-cookies.html",
  "estadisticas-editoriales.html", "salud-fuentes.html"]) {
  const html = read(page);
  const block = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(block, page + " sin JSON-LD tras moverlo");
  assert(html.indexOf(block[0]) <
    html.indexOf('<link rel="stylesheet" href="./accesibilidad.css">'),
    page + ": JSON-LD antes de accesibilidad.css");
  const types = JSON.parse(block[1])["@graph"].map((n) => n["@type"]);
  assert.deepStrictEqual(types, ["WebPage", "BreadcrumbList"],
    page + " JSON-LD intacto");
}

/* 2) Frescura del directo y exclusiones del SW intactas. */
const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 47,
  "SW v47 o posterior");
assert(sw.includes('if (request.method !== "GET") return;'),
  "POST (contador de visitas) sin interceptar");
assert(sw.includes('!url.hostname.endsWith(".supabase.co")'),
  "Supabase fuera de la cache de imagenes");
assert(sw.includes("SLOW_DATA_FRESH_MS = 3 * 60 * 1000"));
assert(sw.includes("BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000"));

/* 3) Gate de sesion en community-points.js y cuenta.js. */
const points = read("community-points.js");
assert(points.includes("hasSessionLike"), "gate de sesion en puntos");
assert(points.includes('window.addEventListener("storage"'),
  "login en otra pestana despierta el monedero");
assert(points.includes('window.addEventListener("pelota:need-supabase"'),
  "peticion explicita de supabase intacta");
const cuenta = read("cuenta.js");
assert(cuenta.includes("if (hasSessionLike()) loadLibrary();"),
  "cuenta no descarga supabase-js en anonimo");
assert(cuenta.includes("else resolveReady(null);"),
  "ready se resuelve en anonimo sin cargar la libreria");

/* Comportamiento de community-points.js con mocks: en anonimo no se
   programa arranque ni se descarga nada; con sesion guardada si; y
   el evento storage de un login en otra pestana lo despierta. */
function runPoints({ storage = {}, hash = "" } = {}) {
  const listeners = {};
  const timers = [];
  const appended = [];
  const sandbox = {
    console, URL, Promise, Set, Map, Date, JSON, Event: class {},
    location: { hash },
    localStorage: storage,
    document: {
      readyState: "complete",
      head: { appendChild: (tag) => appended.push(tag) },
      createElement: () => ({}),
      addEventListener: () => {},
      getElementById: () => null,
    },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    requestIdleCallback: (fn) => fn(),
  };
  sandbox.window = {
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    dispatchEvent: () => {},
    setTimeout: sandbox.setTimeout,
    requestIdleCallback: sandbox.requestIdleCallback,
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(points, sandbox);
  return { listeners, timers, appended, sandbox };
}

/* Anonimo: sin arranque programado (load ya paso, readyState complete)
   y sin descarga; solo queda el oyente de storage. */
let run = runPoints();
assert.strictEqual(run.timers.length, 0,
  "anonimo: no se programa el arranque del monedero");
assert.strictEqual(run.appended.length, 0,
  "anonimo: no se descarga supabase-js");
assert(run.listeners.storage && run.listeners.storage.length === 1,
  "anonimo: oyente storage armado");
/* Login en otra pestana: storage con token nuevo arranca ya. */
run.listeners.storage[0]({
  key: "sb-dhqyayfjthubyauxfndv-auth-token", newValue: "{}" });
assert.strictEqual(run.appended.length, 1,
  "login en otra pestana descarga supabase-js y arranca");
assert(String(run.appended[0].src).includes("supabase-js"),
  "la descarga es supabase-js");

/* Con sesion guardada: arranque programado como siempre. */
run = runPoints({ storage: { "sb-x-auth-token": "{}" } });
assert(run.timers.length >= 1,
  "con sesion: arranque del monedero programado");

/* Enlace de acceso (magic link/recuperacion) en el hash: arranca. */
run = runPoints({ hash: "#access_token=abc&type=magiclink" });
assert(run.timers.length >= 1,
  "enlace de acceso: arranque del monedero programado");

/* Comportamiento del SW: si una pieza del precache falla la primera
   vez, se reintenta solo esa y la instalacion termina bien. */
async function checkServiceWorker() {
  const listeners = {};
  const attempts = new Map();
  const stored = new Map();
  const cache = {
    async add(request) {
      const url = request.url;
      attempts.set(url, (attempts.get(url) || 0) + 1);
      if (url.endsWith("/marcadores.html") && attempts.get(url) === 1) {
        throw new Error("red que parpadea");
      }
      stored.set(url, true);
    },
    async match() { return undefined; },
    async put() {},
    async keys() { return []; },
    async delete() { return true; },
  };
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
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
      match: async () => undefined,
    },
    fetch: async () => { throw new Error("offline"); },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(sw, sandbox);
  let installWait = null;
  listeners.install({ waitUntil(p) { installWait = Promise.resolve(p); } });
  await installWait;
  const marcadores = [...attempts.keys()]
    .find((u) => u.endsWith("/marcadores.html"));
  assert.strictEqual(attempts.get(marcadores), 2,
    "la pieza que fallo se reintenta una vez");
  assert(stored.has(marcadores), "marcadores precacheado al reintento");
  for (const [url, n] of attempts) {
    if (url !== marcadores) {
      assert.strictEqual(n, 1, "sin reintento innecesario: " + url);
    }
  }
}

checkServiceWorker()
  .then(() => console.log("perf-pwa-165: OK (" + pages.length + " paginas)"))
  .catch((error) => { console.error(error); process.exit(1); });
