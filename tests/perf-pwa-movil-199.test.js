/* Tanda rendimiento/PWA/movil tras PR #198 (SW v61):
   - Precargas en cabecera: noticias.json en portada (es el fetch que
     pinta lo editorial; antes se descubria al final del body) y la
     libreria Supabase + supabase-guard.js en las 11 paginas que la
     cargan al final del body (9 bloqueantes + Fantasy/Basket diferidas):
     la descarga arranca con el HTML, el orden de ejecucion no cambia.
     Chart.js igual en jugador.html.
   - SW v61: precache sin community-rewards.js (solo portada, en idle)
     ni integraciones-futuras.js (configuracion desactivada); espera
     de red en navegaciones/datos vivos de 1,5s a 1s antes de servir
     la copia en cache.
   - Movil sin solapes: banner de cookies por encima de la barra
     inferior (antes la tapaba entera en la primera visita), banner/
     panel de cookies y dialogos con alto util 100dvh y scroll
     interno (apaisado de poca altura), aviso de version nueva por
     encima de la fila menu/chat/agente, e impresion sin barra,
     cookies, agente ni chat.
   Ejecutar: node tests/perf-pwa-movil-199.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 61,
  "SW v61 o posterior");
/* Tras #298: community-rewards sigue fuera del precache (necesita
   Supabase), pero protegido de la poda porque juegos.html
   precacheada ya lo carga con defer, no solo la portada en idle. */
const shell199 = sw.split("const CORE_SHELL")[0];
assert(!shell199.includes('"./community-rewards.js"'),
  "community-rewards.js fuera del precache (necesita Supabase)");
assert(sw.includes('"./community-rewards.js"]'),
  "community-rewards.js protegido de la poda");
assert(!sw.includes('"./integraciones-futuras.js"'),
  "integraciones-futuras.js fuera del precache (desactivado)");
assert(!sw.includes(", 1500)"), "sin esperas de red de 1,5s en el SW");
assert((sw.match(/networkFirst\(event, request, key, 1000\)/g) || []).length >= 3,
  "navegaciones y datos vivos esperan 1s antes de servir cache");

/* Precarga de Supabase solo donde la pagina carga la libreria, y
   siempre en la cabecera (antes del </head>), no junto al script. */
const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
let preloaded = 0;
for (const page of pages) {
  const html = read(page);
  const loadsLib = html.includes(`src="${CDN}"`);
  const preload = `<link rel="preload" as="script" href="${CDN}">`;
  if (loadsLib) {
    assert(html.includes(preload), page + ": sin precarga de Supabase");
    assert(html.indexOf(preload) < html.indexOf("</head>"),
      page + ": precarga de Supabase fuera de la cabecera");
    assert(html.includes('<link rel="preload" as="script" href="./supabase-guard.js">'),
      page + ": sin precarga de supabase-guard.js");
    preloaded += 1;
  } else {
    assert(!html.includes(preload),
      page + ": precarga Supabase sin cargar la libreria (descarga inutil)");
  }
}
assert(preloaded >= 10, "10+ paginas con Supabase precargado (calendario ya no lo carga al abrir)");

const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert(index.includes('<link rel="preload" as="fetch" href="./noticias.json" crossorigin'),
  "portada precarga noticias.json");
assert(index.indexOf('rel="preload" as="fetch" href="./noticias.json"') <
  index.indexOf("</head>"), "precarga de noticias en la cabecera");

const jugador = read("jugador.html") + read("jugador.js");
assert(!jugador.includes('rel="preload" as="script" href="https://cdn.jsdelivr.net/npm/chart.js'),
  "jugador ya no precarga Chart.js (perezoso desde v76)");
assert(jugador.includes("ensureChart"), "jugador carga Chart.js bajo demanda");

const barra = read("barra-inferior.css");
assert(barra.includes("body:has(#pcSiteNav) #pc-cookie-banner"),
  "banner de cookies por encima de la barra inferior");
assert(barra.includes("max-height:calc(100dvh - 116px"),
  "banner elevado sin salirse por arriba");

const a11y = read("accesibilidad.css");
for (const needle of [
  "dialog{max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px)",
  "body #pc-cookie-banner,body #pc-cookie-settings",
  "#pc-update-toast",
  "bottom:calc(152px + env(safe-area-inset-bottom,0px))!important",
  "#pcSiteNav,#pc-cookie-banner,#pc-cookie-settings",
]) {
  assert(a11y.includes(needle), "accesibilidad.css sin: " + needle);
}

console.log("perf-pwa-movil-199: OK (" + preloaded + " paginas con Supabase precargado)");
