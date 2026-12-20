// Tanda C: porra alineada con el servidor (migración 20261219220000).
// - Partidos/resultados salen de porra_matches, no del JSON ni del cliente.
// - porra_submit solo manda id y goles; porra_ranking solo la semana.
// - Nombre público siempre username, nunca correo, en juegos/comunidad.
// - Fantasy/perfiles: el cliente no escribe presupuesto, puntos ni username.
// Ejecutar: node tests/porra-servidor.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const porra = read("porra.html");
assert.ok(porra.includes('from("porra_matches")'), "porra lee partidos del servidor");
assert.ok(porra.includes("home_team") && porra.includes("away_team"), "equipos del servidor");
assert.ok(
  porra.includes('rpc("porra_submit",{p_match_id:String(match.match_id),p_home_goals:hg,p_away_goals:ag})'),
  "submit solo id y goles"
);
assert.ok(!porra.includes("p_competition") && !porra.includes("p_kickoff"),
  "el cliente no inventa competición ni horario");
assert.ok(porra.includes('rpc("porra_ranking",{p_week_start:weekStart()})'),
  "ranking sin resultados del cliente");
assert.ok(!porra.includes("p_results"), "sin resultados manipulables");
assert.ok(porra.includes("UEFA Champions League"), "Champions con su nombre de servidor");
assert.ok(porra.includes('timeZone:"Europe/Madrid"'), "semana como el servidor");
assert.ok(porra.includes("publicName(r.username)"), "ranking con username");
assert.ok(!/\.email\b/.test(porra), "porra nunca muestra el correo");

for (const page of ["juegos.html", "cuenta.js"]) {
  const src = read(page);
  assert.ok(src.includes('includes("@")') || src.includes("includes('@')") ||
    src.includes("[A-Za-z0-9_.-]{3,24}"),
    `${page}: nombre público sin correos`);
}
assert.ok(!/textContent\s*=\s*[^;]*\.email/.test(read("cuenta.js")),
  "cuenta no pinta el correo como identidad");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("update({team_name:name})"), "fantasy solo renombra el equipo");
assert.ok(!/update\(\{[^}]*\b(budget|total_points)\b/.test(fantasy),
  "fantasy no escribe presupuesto ni puntos");
assert.ok(fantasy.includes("budget:130,total_points:0"),
  "equipo nuevo con presupuesto válido y 0 puntos (política servidor)");

const sync = read("sincronizar_porra.py");
assert.ok(sync.includes("porra_matches?on_conflict=match_id"), "sync upsert por match_id");
assert.ok(sync.includes("SUPABASE_SERVICE_ROLE_KEY"), "sync con service_role del entorno");
assert.ok(!/sb_secret_|service_role.{0,20}eyJ/.test(sync), "sin claves en el script");
assert.ok(sync.includes('"FINISHED"'), "resultados solo con partido finalizado");

const migration = read("supabase/migrations/20261219220000_juegos_comunidad_autoridad.sql");
assert.ok(migration.includes("porra_matches_public_read"), "lectura pública de partidos");
assert.ok(migration.includes("revoke insert, update, delete, truncate"),
  "cliente sin escritura en porra");
assert.ok(migration.includes("grant update (team_name)"), "fantasy: solo team_name");
assert.ok(migration.includes("grant update (favorite_team_id, favorite_team_ids)"),
  "perfiles: solo favoritos");
assert.ok(migration.includes("pr.username like '%@%'"), "ranking servidor sin correos");
assert.ok(migration.includes("budget = any (array[100.00, 130.00])"),
  "presupuesto inicial validado en servidor");

assert.ok(/CACHE_NAME\s*=\s*"pelota-caliente-v\d+"/.test(read("sw.js")), "caché versionada");

// Pendiente fuera del conector (la GitHub App no tiene permiso de
// workflows): añadir a sincronizar-futbol.yml el paso
// "python sincronizar_porra.py" con los secretos de Supabase y guardar
// datos_marcadores.json en el commit. Ver cuerpo de la PR.
assert.ok(!sync.includes('"Spanish First Division",') && !sync.includes('"Spanish Second Division",'),
  "sync sin duplicados BDFutbol con hora falsa");
assert.ok(!porra.includes("Spanish First Division") && !porra.includes("Spanish Second Division"),
  "porra sin duplicados BDFutbol");
assert.ok(porra.includes('"Primera Division":"LaLiga"'), "LaLiga con su nombre");

console.log("porra-servidor.test.js OK");
