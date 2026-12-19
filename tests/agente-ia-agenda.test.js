// Agente IA: la agenda de partidos entra completa en el contexto.
// Regresión: preguntar "¿qué partidos hay hoy en LaLiga?" citaba 1 de 4,
// porque el contexto puntuaba palabras y los datos llaman a LaLiga
// "Primera Division". Ahora la agenda del día/competición es determinista.
// Ejecutar: node tests/agente-ia-agenda.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const fn = fs.readFileSync(
  path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");

assert.ok(fn.includes("agendaFor(question, matches, feed, site.matchesAt)"), "agenda en el contexto");
assert.ok(fn.includes('label: "LaLiga", names: ["Primera Division", "Spanish First Division", "Spanish La Liga"]'),
  "LaLiga reconoce su nombre en los datos");
assert.ok(fn.includes('asked: ["laliga"'), "entiende cómo lo pide la gente");
assert.ok(fn.includes("AGENDA COMPLETA DE"), "agenda con recuento");
assert.ok(fn.includes("enuméralos TODOS"), "orden de listar todos");
assert.ok(fn.includes('timeZone: "Europe/Madrid"'), "día y hora de Madrid");
assert.ok(fn.includes("datos_marcadores.json") && fn.includes("datos_deportivos.json")
  && fn.includes("datos_proximos.json"), "fusiona ventana, resultados y próximos");
assert.ok(fn.includes('m.id.startsWith("bdf-")'), "sin duplicados ni horas falsas BDFutbol");
assert.ok(fn.includes("hora por confirmar"), "hora BDFutbol no se inventa");
assert.ok(!fn.includes("loadDocs"), "sin el contexto por palabras para partidos");
assert.ok(fn.includes('live || agenda.includes("AGENDA COMPLETA") ? 900 : 420')
  && fn.includes("max_completion_tokens: maxTokens"), "sitio para enumerar agenda o directo");

console.log("agente-ia-agenda.test.js OK");
