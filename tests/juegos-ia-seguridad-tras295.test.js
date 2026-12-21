// Juegos/IA/seguridad tras PR #295: la porra llevaba sin
// sincronizarse en servidor desde el 2026-12-19 (sincronizar_porra.py
// sin workflow; 48 partidos pasados sin cerrar en produccion y el
// ranking incompleto) y el cierre era lista negra de estados.
// Ahora sincroniza el workflow de clasificaciones (cada 4 h, con
// secretos de Supabase) y el cierre es lista blanca SCHEDULED/TIMED
// en cliente y servidor.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const clasif = read("sincronizar_clasificaciones.py");
assert.ok(clasif.includes("def sincronizar_porra()"), "hook de porra");
assert.ok(clasif.includes("import sincronizar_porra as porra"));
assert.ok(clasif.includes("porra.build_rows"), "filas desde marcadores");
assert.ok(clasif.includes("porra.upsert_rows(rows,SB,SB_KEY)"),
  "upsert con los secretos ya presentes en ese workflow");
const main = clasif.slice(clasif.indexOf("def main()"));
assert.ok(main.indexOf("sincronizar_porra()") <
  main.indexOf("sincronizar_rfef_wikipedia()"),
  "la porra va antes: si PitchAPI cae, la porra ya quedo sincronizada");
assert.ok(clasif.includes("porra_error"),
  "un fallo de porra no tumba clasificaciones pero deja el workflow en rojo");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(clasif), "sin claves");

const porraJs = read("porra.js");
assert.ok(porraJs.includes('const OPEN=["SCHEDULED","TIMED"];'));
assert.ok(porraJs.includes('.in("status",OPEN)'), "cliente lista blanca");
assert.ok(!porraJs.includes("CLOSED"), "sin lista negra en cliente");

const mig = read("supabase/migrations/20261221190000_porra_cierre_lista_blanca.sql");
assert.ok(mig.includes("not in ('SCHEDULED', 'TIMED')"),
  "servidor lista blanca");
assert.ok(mig.includes("security definer set search_path to ''"));
assert.ok(mig.includes("v_match.kickoff <= now()"), "cierre por hora intacto");
assert.ok(mig.includes("Rollback:"), "rollback documentado");

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 107, "SW v107 o posterior");

console.log("juegos-ia-seguridad-tras295.test.js OK");
