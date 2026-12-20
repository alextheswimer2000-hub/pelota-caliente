// Tanda tras PR #214: seguridad + IA + datos/contenido.
// Ejecutar: node tests/tanda-215-seguridad-ia-datos.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

// Chat: la tabla original (con user_id) ya no es legible por cualquier
// usuario con sesion; solo el autor lee sus filas. Lo publico sigue
// en el espejo live_chat_public de la #214.
const mig = read("supabase/migrations/20261220030000_chat_privacidad_antispam.sql");
assert.ok(mig.includes('drop policy if exists "Anyone can read live chat"'),
  "fuera la lectura publica del original");
assert.ok(mig.includes('create policy "Users can read own live chat"'),
  "lectura solo del autor");
assert.ok(mig.includes("using ((select auth.uid()) = user_id)"),
  "policy propia por auth.uid");
assert.ok(mig.includes("revoke select on table public.live_chat_messages from anon"),
  "anon sin lectura del original");
assert.ok(!/create policy[^;]*live_chat_messages[^;]*using \(true\)/.test(mig),
  "ninguna policy nueva qual=true en el original");
// Anti-spam: duplicado en 2 min, 20 mensajes/10 min, max 3 enlaces,
// manteniendo sesion, nombre desde profiles y freno de 5 s.
for (const needle of ["interval '2 minutes'", "interval '10 minutes'",
    "recent_count >= 20", "link_count > 3", "interval '5 seconds'",
    "pg_advisory_xact_lock", "live_chat_messages_user_created_idx"]) {
  assert.ok(mig.includes(needle), "anti-spam chat: " + needle);
}
// El cliente sigue necesitando insertar, leer ids propios y borrar.
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes('from("live_chat_public")'), "chat publico del espejo");
assert.ok(index.includes('from("live_chat_messages").select("id").eq("user_id"'),
  "ids propios del original");

// Agente IA: baloncesto mas alla de NBA/ACB/Euroliga no cae al
// contexto de futbol (WNBA, Eurocup, LEB, Primera FEB, femenino).
const agente = read("supabase/functions/agente-ia/index.ts");
const basketRe = eval(agente.match(/const BASKET_RE = (\/.*\/);/)[1]);
const padded = (q) => " " + q.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ") + " ";
for (const q of ["partidos de la WNBA hoy", "clasificacion de la Eurocup",
    "cuando juega el equipo de LEB Oro", "resultados de Primera FEB",
    "copa del rey de baloncesto", "liga femenina de baloncesto"]) {
  assert.ok(basketRe.test(padded(q)), "baloncesto detectado: " + q);
}
assert.ok(!basketRe.test(padded("partidos de LaLiga hoy")),
  "futbol no es baloncesto");
// Noticias de otros deportes si van al modelo (salen en
// noticias.json); marcadores de esos deportes, corte determinista.
assert.ok(agente.includes("const otherSportData = !basket && !basketNewsIntent &&"),
  "noticias de otros deportes no se rechazan");
for (const needle of ["futbol femenino", "liga f", "tenis de mesa",
    "beisbol", "criquet", "titulares sueltos de otros deportes"]) {
  assert.ok(agente.includes(needle), "otros deportes: " + needle);
}
// Historia/plantilla sin contexto: corte sin inventar.
for (const needle of ["entrenador (de|del)", "capitan (de|del)", "dorsal",
    "cuando se fundo", "capacidad del estadio", "precio del fichaje",
    "cuantos balones de oro", "historial entre",
    "cuantas veces se han enfrentado"]) {
  assert.ok(agente.includes(needle), "agente corte: " + needle);
}
// Frescura declarada: agenda y clasificacion dicen de cuando son los
// datos publicados; noticias viejas no se venden como de hoy.
for (const needle of ["matchesAt", "standingsAt", "ultima_actualizacion",
    "publishedAgeH > 3", "actualizados el",
    "no la presentes como de hoy"]) {
  assert.ok(agente.includes(needle), "frescura IA: " + needle);
}

// live-scores: freno por IP a los fallos de cache antes de gastar la
// cuota global del proveedor.
const live = read("supabase/functions/live-scores/index.ts");
assert.ok(live.includes("upstream:ip:${ipHash}"), "freno proveedor por IP");
assert.ok(live.indexOf("upstream:ip:") < live.indexOf("upstream:global"),
  "freno por IP antes que el global");
assert.ok(live.includes("p_limit: 15"), "15 fallos de cache/min por IP");

// Migraciones recientes sin version duplicada.
const migs = fs.readdirSync(path.join(root, "supabase/migrations"))
  .filter((f) => f.endsWith(".sql") && f >= "20261219");
const versions = migs.map((f) => f.split("_")[0]);
assert.strictEqual(new Set(versions).size, versions.length,
  "versiones de migracion recientes unicas");

console.log("tanda-215-seguridad-ia-datos: OK");
