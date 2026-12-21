/* Tanda rendimiento/PWA/accesibilidad/SEO tras PR #167 (SW v48):
   - PWA: chequeo de actualizacion al volver a la pestana/recuperar
     conexion (max. cada 30 min) y aviso descartable para recargar
     cuando un SW nuevo toma el control de una sesion ya controlada.
     Nunca recarga solo ni avisa en la primera instalacion.
   - Agente IA: carga tras window load + idle, sin competir con la
     carga principal de datos/fotos.
   - navegacion.js llega a calendario/equipo/equipos/jugador/
     estadisticas-jugadores (prefetch por intencion, medios diferidos,
     noopener y agente en idle tambien ahi).
   - Cookies: el dialogo de ajustes atrapa el foco (Tab) y Escape
     funciona aunque el foco haya salido del panel.
   - SEO: canonical/og:url de equipo y jugador llevan el id validado;
     og/twitter description y titulo se sincronizan con la ficha.
   - A11y: th scope="col" en tablas de datos; cifras tabulares,
     mailto/tel que parten y pantallas lentas sin desenfoque.
   Ejecutar: node tests/perf-pwa-a11y-seo-168.test.js */
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const read = (name) => { const base = fs.readFileSync(name, "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"]})[name]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v91: HTML+CSS+JS */

const nav = read("navegacion.js");
const sw = read("sw.js");
const css = read("accesibilidad.css");
const cookie = read("cookie-consent.js");

assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 48,
  "SW v48 o posterior");

/* PWA: chequeo con freno y aviso solo con controlador previo. */
for (const m of ["getRegistration", "reg.update()", "30 * 60 * 1000",
  "controllerchange", "hadController", "pc-update-toast",
  'role", "status"', "Ahora no"]) {
  assert(nav.includes(m), "navegacion.js sin " + m);
}
assert(!/controllerchange[\s\S]{0,400}location\.reload\(\)/.test(
  nav.split("reload.addEventListener")[0].split("controllerchange")[1] || ""),
  "el aviso no debe recargar solo");

/* Agente tras load + idle. */
assert(nav.includes('window.addEventListener("load", idle'),
  "agente IA espera al load");
assert(nav.includes("requestIdleCallback(load"),
  "agente IA sigue en idle");

/* navegacion.js en las paginas de datos, al final del body. */
for (const page of ["calendario.html", "equipo.html", "equipos.html",
  "jugador.html", "estadisticas-jugadores.html"]) {
  const html = read(page);
  assert(html.includes('<script defer src="./navegacion.js"></script>'),
    page + " sin navegacion.js");
  assert(html.indexOf("navegacion.js") > html.indexOf("</main>"),
    page + ": navegacion.js debe ir tras el contenido");
}

/* Cookies: trampa de foco y limpieza del listener. */
for (const m of ["settingsKeyHandler", 'event.key!=="Tab"',
  "panel.contains(document.activeElement)",
  'document.removeEventListener("keydown",settingsKeyHandler,true)']) {
  assert(cookie.includes(m), "cookie-consent.js sin " + m);
}

/* SEO fichas: canonical con id y metas sincronizadas. */
for (const page of ["equipo.html", "jugador.html"]) {
  const html = read(page) + read(page.replace(".html", ".js"));
  for (const m of ['link[rel="canonical"]', 'meta[property="og:url"]',
    'meta[property="og:description"]', 'meta[name="twitter:title"]',
    'meta[name="twitter:description"]', '"?id="+encodeURIComponent(id)']) {
    assert(html.includes(m), page + " sin " + m);
  }
}

/* A11y: scope en cabeceras y capa CSS. */
for (const page of ["clasificaciones.html", "equipo.html",
  "estadisticas-jugadores.html", "jugador.html"]) {
  const html = read(page);
  assert(!/<th>/.test(html) && !/<th class=/.test(html) &&
    !/<th id=/.test(html), page + " con th sin scope");
  assert(html.includes('<th scope="col"'), page + " sin th scope=col");
}
for (const m of ["font-variant-numeric:tabular-nums",
  'a[href^="mailto:"]', "@media (update:slow)", "#pc-update-toast"]) {
  assert(css.includes(m), "accesibilidad.css sin " + m);
}
assert.strictEqual(css.split("{").length, css.split("}").length,
  "llaves CSS desequilibradas");

/* Sintaxis de los JS tocados y de los inline de las paginas tocadas. */
for (const file of ["navegacion.js", "cookie-consent.js", "sw.js"]) {
  new vm.Script(read(file), { filename: file });
}
for (const page of ["calendario.html", "equipo.html", "equipos.html",
  "jugador.html", "estadisticas-jugadores.html", "clasificaciones.html"]) {
  const html = read(page);
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1]).filter((code) => code.trim());
  inline.forEach((code, i) =>
    new vm.Script(code, { filename: page + "#inline" + i }));
}
console.log("perf-pwa-a11y-seo-168 OK");
