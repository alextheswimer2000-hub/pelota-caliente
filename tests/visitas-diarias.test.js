/* Contador de visitas diarias: una por navegador y dia, sin cookies
   ni identificador, total agregado en Supabase con tope por red.
   Ejecutar: node tests/visitas-diarias.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => fs.readFileSync(name, "utf8");

/* Portada: pastilla visible arriba y en el pie, script cargado. */
const index = read("index.html");
assert.strictEqual(index.split("data-pc-visitas-hoy").length - 1, 2,
  "contador en cabecera de portada y en el pie");
assert(index.includes('<script defer src="./visitas.js"></script>'),
  "visitas.js cargado en portada");
const sw = read("sw.js");
assert(sw.includes('"./visitas.js"'), "visitas.js precacheado en el SW");

/* Cliente: sin cookies ni fingerprinting, marcador solo con la fecha. */
const client = read("visitas.js");
assert(!/document\.cookie|navigator\.userAgent|canvas|screen\.|hardwareConcurrency/.test(client),
  "sin cookies ni fingerprinting en el cliente");
assert(client.includes('MARKER_KEY = "pc_visita_dia_v1"'));
assert(client.includes("registrar_visita") && client.includes("visitas_hoy"));

/* Migracion: RLS sin politicas, sin grants de tabla, RPC con topes,
   sal diaria, limpieza y nada de IP en claro. */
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
assert(sql.includes("grant execute on function public.registrar_visita(text) to anon, authenticated"));
assert(sql.includes("grant execute on function public.visitas_hoy() to anon, authenticated"));
assert(sql.includes("revoke all on function public.registrar_visita(text) from public"));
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

/* Politicas: el contador queda explicado a la persona usuaria. */
assert(read("politica-privacidad.html").includes("contador agregado de visitas diarias"));
assert(read("politica-cookies.html").includes("pc_visita_dia_v1"));

/* Comportamiento del cliente con mocks. */
async function runClient({ marker, server }) {
  const calls = [];
  const store = new Map(marker ? [["pc_visita_dia_v1", marker]] : []);
  const node = { hidden: true, textContent: "", title: "",
                 setAttribute() {}, style: {} };
  const sandbox = {
    console, Intl, Date, JSON, Number, Array, Map, Promise,
    Uint8Array, Error, String,
    document: {
      readyState: "complete",
      querySelectorAll: () => [node],
      querySelector: () => null,
      createElement: () => ({ ...node }),
      addEventListener() {},
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    },
    fetch: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return server(url);
    },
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

(async () => {
  /* Primera visita del dia: registra con token efimero de 32 hex,
     guarda solo la fecha y pinta la cifra. */
  let r = await runClient({
    marker: null,
    server: ok({ dia: madridToday, visitas: 7, contado: true }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert(r.calls[0].url.endsWith("/rpc/registrar_visita"));
  assert(/^[a-f0-9]{32}$/.test(r.calls[0].body.p_token), "token efimero");
  assert.strictEqual(r.store.get("pc_visita_dia_v1"), madridToday,
    "en el navegador solo queda la fecha");
  assert.strictEqual(r.node.hidden, false);
  assert(r.node.textContent.includes("7 visitas hoy"), r.node.textContent);

  /* Mismo navegador, mismo dia: solo lee, no vuelve a contar. */
  r = await runClient({
    marker: madridToday,
    server: ok({ dia: madridToday, visitas: 9, contado: false }),
  });
  assert.strictEqual(r.calls.length, 1);
  assert(r.calls[0].url.endsWith("/rpc/visitas_hoy"), "revisita solo lee");
  assert(r.node.textContent.includes("9 visitas hoy"));

  /* Marcador de ayer: vuelve a contar. */
  r = await runClient({
    marker: "2000-01-01",
    server: ok({ dia: madridToday, visitas: 1, contado: true }),
  });
  assert(r.calls[0].url.endsWith("/rpc/registrar_visita"));
  assert(r.node.textContent.includes("1 visita hoy"), "singular");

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
