/* Contador de visitas diarias PRIVADO: cuenta una por navegador y
   dia, sin cookies ni identificador, total agregado en Supabase con
   tope por red; la cifra solo la devuelve el servidor a la sesion
   administradora (migracion 20261220040000), nunca a visitantes ni
   a cuentas normales.
   Ejecutar: node tests/visitas-diarias.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

/* Portada: pastilla arriba y en el pie, oculta de nacimiento. */
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.strictEqual(index.split("data-pc-visitas-hoy").length - 1, 2,
  "contador en cabecera de portada y en el pie");
assert.strictEqual(index.split("data-pc-visitas-hoy hidden").length - 1, 2,
  "contador privado: nace hidden, sin cifra ni hueco para el resto");
assert(index.includes('<script defer src="./visitas.js"></script>'),
  "visitas.js cargado en portada");
const sw = read("sw.js");
assert(sw.includes('"./visitas.js"'), "visitas.js precacheado en el SW");

/* Cliente: sin cookies ni fingerprinting, marcador solo con la
   fecha, y ningun identificador de administracion en el codigo:
   quien decide es el servidor con el token de sesion. */
const client = read("visitas.js");
assert(!/document\.cookie|navigator\.userAgent|canvas|screen\.|hardwareConcurrency/.test(client),
  "sin cookies ni fingerprinting en el cliente");
assert(!/@|administradores|es_administrador/.test(
  client.replace(/\/\*[\s\S]*?\*\//g, "")),
  "sin correos ni lista de administradores en el cliente");
assert(client.includes('MARKER_KEY = "pc_visita_dia_v1"'));
assert(client.includes("registrar_visita") && client.includes("visitas_hoy"));
assert(client.includes("sessionToken()"),
  "el token de sesion viaja para que el servidor autorice la cifra");

/* Migracion original: RLS sin politicas, sin grants de tabla, RPC
   con topes, sal diaria, limpieza y nada de IP en claro. */
const sql = read("supabase/migrations/20261219250000_visitas_diarias.sql");
for (const table of ["visitas_diarias", "visitas_dedupe",
                     "visitas_red_dia", "visitas_sal"]) {
  assert(sql.includes("alter table public." + table + " enable row level security"),
    table + " con RLS");
  assert(sql.includes("revoke all on table public." + table),
    table + " sin grants para anon/authenticated");
}
assert(!/create policy/i.test(sql), "sin politicas: solo RPC");
assert(sql.includes("security definer set search_path to ''"));
assert(sql.includes("Europe/Madrid"), "el dia es el de Madrid");
assert(sql.includes("conteo < 10"), "tope de 10 por red y dia");
assert(sql.includes("visitas < 200000"), "tope global diario");
assert(sql.includes("gen_random_bytes(32)"), "sal aleatoria diaria");
assert(sql.includes("delete from public.visitas_dedupe where dia < v_dia - 1"),
  "hashes borrados al pasar un dia completo");
assert(sql.includes("cf-connecting-ip") && sql.includes("sb-forwarded-for"),
  "solo cabeceras de red puestas por el borde");
assert(!/x-real-ip/.test(sql.replace(/--.*$/gm, "")),
  "x-real-ip no se usa: lo puede inventar el cliente");
assert(!/\bip\b\s+(text|inet)/i.test(sql), "ninguna columna de IP en claro");

/* Migracion privada: tabla de administradores inaccesible desde la
   web, cifra solo para administracion y visitas_hoy sin anon. */
const priv = read("supabase/migrations/20261220040000_visitas_solo_admin.sql");
assert(priv.includes("create table if not exists public.administradores"));
assert(priv.includes("alter table public.administradores enable row level security"));
assert(priv.includes(
  "revoke all on table public.administradores from public, anon, authenticated"));
assert(!/create policy/i.test(priv), "administradores sin politicas");
assert(priv.includes("auth.uid()"), "admin se reconoce por la sesion, no por datos publicos");
assert(priv.includes("'privado', true"), "sin admin no sale la cifra");
assert(priv.includes("revoke all on function public.visitas_hoy() from public, anon"),
  "visitas_hoy deja de estar concedida a anon");
assert(priv.includes("grant execute on function public.visitas_hoy() to authenticated"));
assert(priv.includes(
  "grant execute on function public.registrar_visita(text) to anon, authenticated"),
  "contar sigue abierto a todo el mundo");
assert(!/grant execute on function public\.visitas_hoy\(\) to anon/.test(priv));
/* Ningun correo ni user_id sembrado en la migracion: la activacion
   se documenta con el username como marcador, sin datos reales. */
assert(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(priv), "sin correos en la migracion");
assert(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(priv),
  "sin user_id en la migracion");
assert(priv.includes("where username = '<username>'"),
  "activacion documentada sin publicar identificadores");

/* Politicas: el contador privado queda explicado. */
assert(read("politica-privacidad.html").includes("contador agregado de visitas diarias"));
assert(read("politica-privacidad.html").includes("solo puede ver la administración"));
assert(read("politica-cookies.html").includes("pc_visita_dia_v1"));

/* Comportamiento del cliente con mocks. */
async function runClient({ marker, session, server }) {
  const calls = [];
  const store = new Map(marker ? [["pc_visita_dia_v1", marker]] : []);
  if (session) {
    store.set("sb-dhqyayfjthubyauxfndv-auth-token", JSON.stringify(session));
  }
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, v); localStorage[k] = v; },
  };
  for (const [k, v] of store) localStorage[k] = v;
  const node = { hidden: true, textContent: "", title: "", tagName: "SPAN",
                 setAttribute() {}, style: {} };
  const sandbox = {
    console, Intl, Date, JSON, Number, Array, Map, Promise, Object,
    Uint8Array, Error, String,
    document: {
      readyState: "complete",
      visibilityState: "visible",
      querySelectorAll: () => [node],
      querySelector: () => null,
      createElement: () => ({ ...node }),
      addEventListener() {},
    },
    localStorage,
    fetch: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
      return server(url);
    },
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.crypto = require("crypto").webcrypto;
  sandbox.setTimeout = (fn) => { fn(); return 0; };
  vm.createContext(sandbox);
  vm.runInContext(client, sandbox);
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  return { calls, store, node };
}
const madridToday = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const ok = (data) => async () => ({ ok: true, json: async () => data });
const validSession = {
  access_token: "token-de-sesion",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
};

(async () => {
  /* Visitante anonimo, primera visita: cuenta, pero el servidor no
     le devuelve la cifra y no se pinta nada. */
  let r = await runClient({
    marker: null,
    server: ok({ dia: madridToday, privado: true, contado: true }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert(r.calls[0].url.endsWith("/rpc/registrar_visita"));
  assert(/^[a-f0-9]{32}$/.test(r.calls[0].body.p_token), "token efimero");
  assert(!r.calls[0].headers.Authorization.includes("token-de-sesion"));
  assert.strictEqual(r.store.get("pc_visita_dia_v1"), madridToday,
    "en el navegador solo queda la fecha");
  assert.strictEqual(r.node.hidden, true, "anonimo no ve la cifra");
  assert.strictEqual(r.node.textContent, "");

  /* Visitante anonimo ya contado hoy: ni siquiera pide la cifra. */
  r = await runClient({
    marker: madridToday,
    server: ok({ dia: madridToday, visitas: 9, contado: false }),
  });
  assert.strictEqual(r.calls.length, 0, "anonimo no llama a visitas_hoy");
  assert.strictEqual(r.node.hidden, true);

  /* Sesion administradora, primera visita: token de sesion en la
     peticion y cifra pintada. */
  r = await runClient({
    marker: null,
    session: validSession,
    server: ok({ dia: madridToday, visitas: 7, contado: true }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert(r.calls[0].url.endsWith("/rpc/registrar_visita"));
  assert.strictEqual(r.calls[0].headers.Authorization, "Bearer token-de-sesion");
  assert.strictEqual(r.node.hidden, false);
  assert(r.node.textContent.includes("7 visitas hoy"), r.node.textContent);

  /* Sesion administradora ya contada: solo lee y pinta. */
  r = await runClient({
    marker: madridToday,
    session: validSession,
    server: ok({ dia: madridToday, visitas: 9, contado: false }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert(r.calls[0].url.endsWith("/rpc/visitas_hoy"), "revisita solo lee");
  assert(r.node.textContent.includes("9 visitas hoy"));

  /* Cuenta normal con sesion: el servidor responde privado y no
     se pinta nada aunque haya token. */
  r = await runClient({
    marker: madridToday,
    session: validSession,
    server: ok({ dia: madridToday, privado: true }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert.strictEqual(r.node.hidden, true, "cuenta normal no ve la cifra");
  assert.strictEqual(r.node.textContent, "");

  /* Marcador de ayer con sesion admin: vuelve a contar, singular. */
  r = await runClient({
    marker: "2000-01-01",
    session: validSession,
    server: ok({ dia: madridToday, visitas: 1, contado: true }),
  });
  assert(r.calls[0].url.endsWith("/rpc/registrar_visita"));
  assert(r.node.textContent.includes("1 visita hoy"), "singular");

  /* Token caducado y ya contado: no se pide con token caducado. */
  r = await runClient({
    marker: madridToday,
    session: { access_token: "caducado",
               expires_at: Math.floor(Date.now() / 1000) - 60 },
    server: ok({ dia: madridToday, visitas: 9, contado: false }),
  });
  assert.strictEqual(r.calls.length, 0, "token caducado no se envia");
  assert.strictEqual(r.node.hidden, true);

  /* Servidor caido: no se inventa ninguna cifra. */
  r = await runClient({
    marker: null,
    server: async () => { throw new Error("sin red"); },
  });
  assert.strictEqual(r.node.hidden, true, "sin respuesta, contador oculto");
  assert.strictEqual(r.store.has("pc_visita_dia_v1"), false,
    "sin respuesta no se marca el dia como contado");

  console.log("visitas-diarias: OK");
})().catch((error) => { console.error(error); process.exit(1); });
