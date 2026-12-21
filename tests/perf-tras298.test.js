/* Rendimiento/PWA/movil tras #298 (SW v109):
   - integraciones-futuras.js (7 KB, todo desactivado, sin slots en
     el HTML ni usuarios de PCIntegrationSlots) ya no se carga en
     ninguna pagina: una peticion y un parseo menos por pagina y sin
     peticion fallida sin red. El archivo sigue en el repo para
     cuando se configure un proveedor.
   - community-rewards.js protegido de la poda del SW: juegos.html
     precacheada lo carga con defer (ya no es solo portada en idle)
     y la poda podia expulsarlo y obligar a rebajarlo. Sigue fuera
     del precache porque necesita Supabase.
   - Clasificaciones al volver a la pestana: refresco silencioso
     solo si la ultima carga tiene 60 s o mas, sin flash de
     «Cargando datos…» ni 3-5 consultas a Supabase por vuelta. El
     refresco automatico de 120 s sigue igual.
   - Directo 10 s y contador privado intactos.
   Ejecutar: node tests/perf-tras298.test.js */
const fs = require("fs"), assert = require("assert");
const read = (f) => fs.readFileSync(f, "utf8");

const sw = read("sw.js");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 109,
  "SW v109 o posterior");
const shell = sw.split("const CORE_SHELL")[0];
assert(!shell.includes('"./community-rewards.js"'),
  "community-rewards fuera del precache");
assert(sw.includes('"./community-rewards.js"]'),
  "community-rewards protegido de la poda");
assert(!sw.includes('"./integraciones-futuras.js"'),
  "integraciones fuera del SW");

/* Ninguna pagina carga el placeholder desactivado, pero el archivo
   y su configuracion desactivada siguen en el repo. */
for (const name of fs.readdirSync(".").filter((n) => n.endsWith(".html"))) {
  assert(!read(name).includes("integraciones-futuras.js"),
    name + ": no carga integraciones-futuras.js desactivado");
}
const integraciones = read("integraciones-futuras.js");
assert(integraciones.includes("enabled: false"),
  "integraciones sigue desactivado en el repo");

/* Clasificaciones: vuelta a la pestana silenciosa y con freno. */
const clasificaciones = read("clasificaciones.js");
assert(clasificaciones.includes("lastLoadAt=Date.now()"),
  "clasificaciones registra la ultima carga");
assert(clasificaciones.includes(
  "if(Date.now()-lastLoadAt>=60000)load(true)"),
  "vuelta a la pestana: refresco silencioso solo tras 60 s");
assert(!clasificaciones.includes("else{load();startStandingsRefresh()}"),
  "sin recarga completa al volver a la pestana");
assert(clasificaciones.includes("load(true)},120000)"),
  "refresco automatico de clasificaciones sigue a 120 s");

/* Directo 10 s y contador privado intactos. */
assert(read("marcadores.js").includes("liveSoon?10000:60000"),
  "directo de marcadores sigue a 10 s");
assert(read("portada.js").includes("liveSoon?10000:60000"),
  "directo de portada sigue a 10 s");
assert(read("index.html").includes("data-pc-visitas-hoy hidden"),
  "contador de visitas sigue oculto al publico");
console.log("perf-tras298 ok");
