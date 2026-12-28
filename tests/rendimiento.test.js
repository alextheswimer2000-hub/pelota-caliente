// Rendimiento: CDN de Supabase con guarda/defer, JSON con caché, 404,
// tipografía del sistema y precache mínimo del service worker.
// Comprobaciones estáticas (sin red) + comportamiento del cliente degradado.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");

const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";

// Páginas que no usan Supabase en su script principal: sin CDN estático
// (community-points.js lo carga perezoso tras load + idle si hace falta).
for (const page of [
  "contacto.html",
  "criterios-editoriales.html",
  "estadisticas-editoriales.html",
  "salud-fuentes.html",
  "jugador.html",
]) {
  assert.ok(!read(page).includes("supabase-js"), `${page} sin CDN estático`);
}

// Ninguna página carga Supabase sin fijar versión.
for (const name of fs.readdirSync(root).filter((n) => n.endsWith(".html"))) {
  assert.ok(
    !read(name).includes("supabase-js@2\""),
    `${name} no debe usar supabase-js@2 sin fijar`
  );
}

// Paginas con DOMContentLoaded: CDN y guarda con defer, en ese orden.
// Desde la tanda 235 tambien calendario/clasificaciones/equipo/equipos/
// estadisticas-jugadores/crear-partida (antes paraban el parser).
for (const page of ["basket-arena.html", "fantasy.html", "juegos.html", "porra.html",
  "clasificaciones.html", "equipo.html", "equipos.html",
  "estadisticas-jugadores.html", "crear-partida.html"]) {
  const html = read(page);
  const cdn = html.indexOf(`<script defer src="${CDN}"></script>`);
  const guard = html.indexOf('<script defer src="./supabase-guard.js"></script>');
  assert.ok(cdn >= 0 && guard > cdn, `${page}: defer CDN + guarda`);
}

// Páginas con cliente creado al parsear: CDN (ya no en el <head>) + guarda
// justo antes del script principal.
for (const page of [
  "modo-carrera.html",
]) {
  const html = read(page);
  const head = html.slice(0, html.indexOf("</head>"));
  assert.ok(!/<script[^>]+supabase-js/.test(head), `${page}: CDN bloqueante fuera del head (preload si vale)`);
  assert.ok(
    html.includes(
      `<script defer src="${CDN}"></script>\n<script defer src="./supabase-guard.js"></script>`
    ) ||
      html.includes(
        `<script defer src="${CDN}"></script><script defer src="./supabase-guard.js"></script>`
      ) ||
      html.includes(
        `<script defer src="${CDN}"></script>\n<script defer src="./supabase-guard.js"></script>\n<script>`
      ),
    `${page}: CDN + guarda antes del script principal`
  );
}

// Jugador: Chart.js perezoso (sin preload ni defer estatico) y guarda
// si el CDN falla; la tabla del historial pinta sin la libreria.
const jugador = read("jugador.html") + read("jugador.js");
assert.ok(!jugador.includes('<script defer src="https://cdn.jsdelivr.net/npm/chart.js@'));
assert.ok(jugador.includes("ensureChart"));
assert.ok(jugador.includes('typeof Chart!=="undefined"'));

// Tipografía: Inter ya no se declara sin cargar; pila del sistema.
for (const name of fs.readdirSync(root).filter((n) => n.endsWith(".html"))) {
  assert.ok(!read(name).includes("font-family:Inter"), `${name} sin Inter fantasma`);
}

// Noticias con no-cache: la app instalada servia la copia de hace
// 51 h; Ultima hora debe pedir red primero (SW network-first).
assert.ok(read("portada.js").includes('fetch("./noticias.json",{cache:"no-cache"})'));
assert.ok(!read("marcadores.html").includes('fetch("./noticias.json",{cache:'));
assert.ok((read("index.html")+read("portada.css")+read("portada.js")).includes('fetch("./datos_proximos.json",{cache:"no-cache"'));

// Service worker: precache mínimo sin duplicar portada, 404 precacheada,
// noticias network-first, fuera de stale-while-revalidate.
const sw = read("sw.js");
assert.ok(sw.includes('"./404.html"'));
assert.ok(!sw.includes('"./index.html",\n "./manifest.json"'), "sin portada duplicada en precache");
assert.ok(sw.includes("STALE_WHILE_REVALIDATE"));
assert.ok(sw.includes('"noticias.json"'));


// Scripts de cola (cookies/integraciones/puntos) siempre con defer:
// no bloquean el parseo y su orden relativo se respeta.
for (const name of fs.readdirSync(root).filter((n) => n.endsWith(".html"))) {
  const html = read(name);
  for (const s of ["cookie-consent.js", "integraciones-futuras.js", "community-points.js"]) {
    assert.ok(!html.includes(`<script src="./${s}"></script>`), `${name}: ${s} sin defer`);
  }
  // Imágenes perezosas con decodificación asíncrona.
  assert.ok(!/(?<![\w.])loading="lazy"(?! decoding="async")/.test(html), `${name}: img lazy sin decoding async`);
  assert.ok(!/\.loading=(["'])lazy\1;(?!\w+\.decoding=(["'])async\2)/.test(html), `${name}: img creada sin decoding async`);
}
assert.ok(sw.includes('"./cuenta.js"'), "cuenta.js en el precache");
assert.ok(read("sincronizar_futbol.py").includes('separators=(",", ":")'), "JSON deportivo minificado");
assert.ok(read("sincronizar_bdfutbol.py").includes('separators=(",", ":")'), "JSON español minificado");

// 404 ligera: sin scripts externos.
const notFound = read("404.html");
assert.ok(!/<script[^>]+src=/.test(notFound), "404 sin scripts externos");
assert.ok(notFound.includes("Página no encontrada"));

// Cliente degradado: consultas y auth resuelven con error/sesión nula,
// nunca lanzan; y si la librería real existe, la guarda no la toca.
async function checkGuard() {
  const listeners = {};
  const sandbox = {
    console,
    setTimeout,
    document: {
      readyState: "complete",
      body: { append() {} },
      getElementById: () => null,
      createElement: () => ({ style: {}, setAttribute() {} }),
      addEventListener: (name, fn) => (listeners[name] = fn),
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("supabase-guard.js"), sandbox);
  assert.strictEqual(sandbox.__pcSupabaseDegraded, true);
  const db = sandbox.supabase.createClient("https://example.invalid", "key");
  const { data, error } = await db.from("profiles").select("*").eq("id", 1).order("id");
  assert.strictEqual(data, null);
  assert.ok(error && error.code === "PC_CDN_UNAVAILABLE");
  const rpc = await db.rpc("heartbeat_user_points");
  assert.ok(rpc.error);
  const session = await db.auth.getSession();
  assert.strictEqual(session.data.session, null);
  assert.strictEqual(session.error, null);
  let initial = "sin llamar";
  db.auth.onAuthStateChange((event, sess) => (initial = [event, sess]));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepStrictEqual(initial, ["INITIAL_SESSION", null]);

  const real = { createClient: () => "real" };
  const sandbox2 = { console, setTimeout, document: sandbox.document, supabase: real };
  sandbox2.window = sandbox2;
  vm.createContext(sandbox2);
  vm.runInContext(read("supabase-guard.js"), sandbox2);
  assert.strictEqual(sandbox2.supabase, real, "no pisa la librería real");
  assert.ok(!sandbox2.__pcSupabaseDegraded);
}

checkGuard().then(
  () => console.log("rendimiento.test.js OK"),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
