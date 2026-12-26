// Rendimiento: Modo Carrera partido en archivos cacheables (SW v87).
// - HTML de ~510 KB a <40 KB: la navegacion network-first ya no
//   rebaja CSS/JS enteros en cada visita ni en cada actualizacion.
// - CSS/JS en archivos aparte enlazados en el mismo orden y punto
//   que los inline originales (cascada y arranque intactos: hub
//   compacto apaisado, alineacion derecha, cartas, Continuar/Crear/
//   Cargar y guardados no cambian).
// - Las 4 piezas protegidas de la poda del SW (sin red abren de
//   verdad una vez visitado) y fuera del precache (primera visita
//   no paga el juego), igual que el HTML del juego.
// Ejecutar: node tests/perf-carrera-partido.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");
const ok = (cond, msg) => assert.ok(cond, msg);

const html = read("modo-carrera.html");
const css = read("modo-carrera.css");
const hubCss = read("modo-carrera-hub.css");
const preJs = read("carrera-musica-entrenamiento.js");
const mainJs = read("modo-carrera.js");
const sw = read("sw.js");

ok(Buffer.byteLength(html) < 40000,
  "HTML de Carrera ligero: " + Buffer.byteLength(html) + " bytes");
ok(!/<style[\s>]/.test(html), "sin <style> inline en el HTML");
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .reduce((n, m) => n + m[1].length, 0);
ok(inlineScripts < 6000,
  "solo scripts inline pequenos (SW/nav/arranque): " + inlineScripts);

// Orden de cascada: CSS principal antes que navegacion/accesibilidad;
// hub CSS despues (mismo punto tardio que los <style> originales).
const at = (needle) => html.indexOf(needle);
ok(at('./modo-carrera.css') > -1 &&
   at('./modo-carrera.css') < at('./navegacion.css') &&
   at('./navegacion.css') < at('./accesibilidad.css'),
  "cascada cabecera: carrera < navegacion < accesibilidad");
ok(at('rel="stylesheet" href="./modo-carrera-hub.css"') >
   at('./accesibilidad.css'),
  "hub CSS tardio, tras accesibilidad como antes");

// Orden de arranque JS: musica/entrenamiento antes de Supabase,
// principal despues de guarda e identidad, sin defer.
ok(at('src="./carrera-musica-entrenamiento.js"') > -1 &&
   at('src="./carrera-musica-entrenamiento.js"') <
     at('src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js') &&
   at('src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js') <
     at('src="./supabase-guard.js"') &&
   at('src="./supabase-guard.js"') < at('src="./carrera-identidad.js"') &&
   at('src="./carrera-identidad.js"') < at('src="./modo-carrera.js"'),
  "orden JS identico al inline original");
ok(/defer src="\.\/modo-carrera\.js"/.test(html) &&
   /defer src="\.\/carrera-musica-entrenamiento\.js"/.test(html),
  "con defer en orden: el arranque no cambia y no bloquea en movil");

// Precarga en head con prioridad baja (descarga en paralelo sin
// robar ancho al CSS ni a Supabase en la primera visita).
for (const [as, file] of [["script", "carrera-musica-entrenamiento.js"],
    ["script", "modo-carrera.js"], ["style", "modo-carrera-hub.css"]]) {
  ok(html.includes(`<link rel="preload" as="${as}" href="./${file}" fetchpriority="low">`),
    "preload baja prioridad: " + file);
}

// Contenido clave intacto en su pieza.
ok(css.includes('id="pc-cartas-cara-escudo-equipacion"') ||
   css.includes("pc-cartas"), "cartas cara/escudo/equipacion en CSS");
ok(hubCss.includes('id="pc-hub-compacto"') &&
   hubCss.includes("grid-template-rows:54px"), "hub compacto en hub CSS");
ok(hubCss.includes(">.pc-lineup-pitch-panel{grid-column:2"),
  "alineacion fija a la derecha");
ok(preJs.includes("careerMusicEngine") && preJs.includes("TRAINING_TYPES"),
  "musica y entrenamiento en el JS previo");
ok(mainJs.includes("pcPlayerFace") && mainJs.includes("saveList"),
  "cartas y guardados en el JS principal");
for (const marca of ["CONTINUAR", "data-pc-start"]) {
  ok(html.includes(marca) || mainJs.includes(marca), "inicio: " + marca);
}

// SW v87+: piezas protegidas de la poda, fuera del precache.
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 87,
  "SW v87 o posterior");
const shell = sw.slice(sw.indexOf("const APP_SHELL"),
  sw.indexOf("const CORE_SHELL"));
const protectedPaths = sw.slice(sw.indexOf("const PROTECTED_PATHS"),
  sw.indexOf("let storesSinceTrim"));
for (const file of ["modo-carrera.css", "modo-carrera-hub.css",
    "carrera-musica-entrenamiento.js", "modo-carrera.js"]) {
  ok(protectedPaths.includes('"./' + file + '"'),
    file + " protegida de la poda");
  ok(!shell.includes('"./' + file + '"'),
    file + " fuera del precache (primera visita ligera)");
}

console.log("perf-carrera-partido: ok");
