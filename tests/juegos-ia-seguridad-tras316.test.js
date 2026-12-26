/* Juegos/IA/seguridad tras #316: guardia IA para cuanto cobra/gana,
   fin de contrato, seguidores en redes, presupuesto/deuda/ingresos
   del club, patrocinador, botas y vida privada (pareja/hijos):
   datos que el contexto no trae y el modelo rellena de memoria.
   Fantasy/Carrera siguen exentos y las noticias de eso van al
   modelo. Sin migracion BD: RLS produccion auditada 86/86 tablas
   con RLS, sin politicas ni grants de escritura para anon,
   funciones security definer con search_path y vistas
   security_invoker (2026-12-26, lectura).
   Ejecutar: node tests/juegos-ia-seguridad-tras316.test.js */
const assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = (n) => fs.readFileSync(path.join(__dirname, "..", n), "utf8");
const agente = read("supabase/functions/agente-ia/index.ts");
for (const p of ["cuanto cobra", "cuanto gana", "hasta cuando tiene contrato",
  "cuando termina su contrato", "cuantos seguidores", "presupuesto (de|del)",
  "deuda (de|del)", "patrocinador (de|del)", "marca de botas",
  "tiene novia", "cuantos hijos", "seguidores en redes",
  "presupuestos o deudas de clubes"])
  assert.ok(agente.includes(p), "guardia IA: " + p);
assert.ok(agente.includes('page !== "fantasy.html" && page !== "modo-carrera.html"'),
  "Fantasy/Carrera exentos de la guardia de datos");
assert.ok(!/sb_secret_[A-Za-z0-9]|service_role.{0,20}eyJ/.test(agente), "sin claves");
console.log("juegos-ia-seguridad-tras316.test.js OK");
