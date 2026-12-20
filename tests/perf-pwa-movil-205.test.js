/* Tanda rendimiento/PWA/tests tras PR #204 (SW v66):
   - Los 3 tests que fallaban quedan en verde: regresiones de la
     tanda 179 restauradas (tomarUnicos, ambiguos, 0-0 programado,
     dia de Madrid, proximos, aviso caducidad, guarda en vuelo,
     anti-carrera, forma y tabla rara) y agujas caducadas puestas
     al dia sin aflojar (VIA_LECTURA, paginas, preload Supabase).
   - Calendario precacheado: sin red y sin visita previa abria la
     404 en vez del calendario.
   - Calendarios JSON sin no-cache: la cache HTTP y la ventana
     fresca del SW sirven los 2,4 MB sin revalidar en cada visita.
   Ejecutar: node tests/perf-pwa-movil-205.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => { const base = fs.readFileSync(name, "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"],"clasificaciones.html":["clasificaciones.css","clasificaciones.js"],"equipos.html":["equipos.css","equipos.js"],"estadisticas.html":["estadisticas.css","estadisticas.js"],"estadisticas-editoriales.html":["estadisticas-editoriales.css","estadisticas-editoriales.js"],"salud-fuentes.html":["salud-fuentes.css","salud-fuentes.js"]})[name]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v93: HTML+CSS+JS */

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 66,
  "SW v66 o posterior");
assert(sw.includes('"./calendario.html"'), "calendario precacheado");

const cal = read("calendario.html");
assert(!cal.includes('fetch(path,{cache:"no-cache"})'),
  "calendarios JSON sin no-cache");
assert(cal.includes("function matchDayKey(m)"), "dia del partido en Madrid");
assert(cal.includes("liveCalEnVuelo"), "un solo refresco en directo en vuelo");

const marc = read("marcadores.html");
assert(marc.includes("AMBIGUOS") && marc.includes('"madrid"'),
  "token ambiguo suelto no fusiona clubes");
assert(marc.includes("(!isLive(m)&&!isDone(m))"),
  "0-0 provisional de programado no es empate");

const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert(index.includes("if(salida.length>=limite)break"),
  "tomarUnicos para al llegar al limite");

const clas = read("clasificaciones.html");
assert(clas.includes("let loadSeq=0") && clas.includes("if(seq!==loadSeq)return"),
  "guarda anti-carrera en clasificaciones");
assert(clas.includes("tablaRara"), "aviso de tabla incompleta o repetida");

console.log("perf-pwa-movil-205: ok");
