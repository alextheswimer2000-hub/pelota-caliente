/* Tanda rendimiento/PWA/accesibilidad/SEO tras PR #174 (SW v49):
   - noticias.json: la cache de enlaces Google del recolector pasa a
     clave hash de 16 hex (ver tests/test_cache_google_compacta.py):
     334 KB -> ~152 KB, gzip 156 KB -> ~39 KB en portada/marcadores.
   - navegacion.js diferido en las 13 paginas que lo cargan: era el
     unico script bloqueante al final del body; el drawer ya nace
     inert en el markup y nada posterior depende de el (cuenta.js ya
     era defer y el orden entre diferidos se respeta).
   - Contador de visitas privado (solo administracion, desde la
     migracion 20261220040000): nace hidden/display:none y sin hueco
     reservado, asi visitantes y cuentas normales no ven ni la
     cifra ni un hueco; visitas.js solo lo muestra si el servidor
     devuelve la cifra a la sesion administradora.
   - Boton de cierre del chat en directo con aria-label (era solo ✕).
   Ejecutar: node tests/perf-pwa-a11y-seo-175.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 49,
  "SW v49 o posterior");

/* navegacion.js diferido donde se carga; ningun bloqueante suelto. */
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
let withNav = 0;
for (const page of pages) {
  const html = read(page);
  assert(!html.includes('<script src="./navegacion.js"></script>'),
    page + ": navegacion.js sigue bloqueante");
  if (html.includes('<script defer src="./navegacion.js"></script>')) withNav += 1;
  /* El drawer nace inert: diferir no deja enlaces tabulables. */
  if (html.includes('id="pcDrawer"')) {
    assert(/<nav id="pcDrawer" inert/.test(html),
      page + ": drawer sin inert en el markup");
  }
}
assert(withNav >= 13, "13+ paginas con navegacion.js diferido (estadisticas se sumo despues)");

/* Contador privado: oculto y sin hueco para quien no es admin. */
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.strictEqual(index.split("data-pc-visitas-hoy hidden").length - 1, 2,
  "contador privado: las dos pastillas nacen hidden");
assert(!/data-pc-visitas-hoy[^>]*min-width/.test(index),
  "contador privado sin hueco reservado en cabecera");
assert(!/data-pc-visitas-hoy[^>]*min-height/.test(index),
  "contador privado sin hueco reservado en el pie");
const visitas = read("visitas.js");
assert(visitas.includes('node.style.visibility = "visible"'),
  "visitas.js no hace visible la pastilla al pintar");
assert(visitas.includes("pill.hidden = true"),
  "pastilla creada sin placeholder nace oculta");
/* Directo y contador intactos: mismas RPC y mismo marcador. */
assert(visitas.includes("registrar_visita") && visitas.includes("visitas_hoy"));
assert(visitas.includes('MARKER_KEY = "pc_visita_dia_v1"'));

/* Cierre del chat con nombre accesible. */
assert(index.includes(
  '<button id="live-chat-close" type="button" aria-label="Cerrar chat en directo">'),
  "boton de cierre del chat sin aria-label");

/* Recolector: clave hash y migracion de la cache historica. */
const recolector = read("actualizar_noticias.py");
for (const m of ["def clave_cache_google", "def compactar_cache_google",
  "hashlib.sha256", "compactar_cache_google(\n    datos_anteriores"]) {
  assert(recolector.includes(m), "actualizar_noticias.py sin " + m);
}
assert(!recolector.includes("ENLACES_RESUELTOS_GOOGLE[enlace]"),
  "la cache sigue guardando la URL entera como clave");

console.log("perf-pwa-a11y-seo-175: OK");
