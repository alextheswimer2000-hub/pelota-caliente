// Agente IA tras #175: cache del finde corta, agenda con nombre del
// dia, proximo partido del equipo citado, como funciona la comunidad
// y baloncesto sin inventar tambien el finde.
// Ejecutar: node tests/agente-ia-juegos-cache.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const fn = fs.readFileSync(
  path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");

// Cache: finde, dia citado y proximo partido son sensibles al tiempo
// (45 s de respuesta y datos del sitio a 60 s, no 5/10 min).
const sensitive = fn.slice(fn.indexOf("const timeSensitive"), fn.indexOf("Deno.serve"));
for (const word of ["finde", "fin de semana", "sabado", "domingo", "lunes",
  "proximo", "siguiente", "cuando juega"]) {
  assert.ok(sensitive.includes(word), `timeSensitive incluye ${word}`);
}
assert.ok(fn.includes("timeSensitive(question) ? 45 * 1000 : 5 * 60 * 1000"),
  "cache corta para lo sensible");
assert.ok(fn.includes("loadSite(timeSensitive(question) ? 60 * 1000 : undefined)"),
  "datos del sitio frescos para el finde");

// Agenda con nombre del dia, no fecha pelada.
assert.ok(fn.includes("const dayName ="), "helper de nombre del dia");
assert.ok(fn.includes("`hoy, ${dayName(day)}`"), "hoy con nombre");
assert.ok(fn.includes("`mañana, ${dayName(day)}`"), "manana con nombre");
assert.ok(fn.includes(": dayName(day);"), "finde con nombre de sabado/domingo");
assert.ok(fn.includes("nombra cada día con su nombre de la semana"),
  "el modelo nombra el dia");
assert.ok(fn.includes("`- ${dayName(m.day)} ${matchLine(m).slice(2)}`"),
  "proximos de competicion con nombre del dia");

// Proximo partido del equipo citado, determinista.
assert.ok(fn.includes("function nextTeamMatchFor(question: string, matches: Match[])"),
  "bloque de proximo partido");
assert.ok(fn.includes("nextTeamMatchFor(question, matches)"), "entra en el contexto");
assert.ok(fn.includes("[basketGuard, gameRules, live, nextTeam, agenda, table, docs]"),
  "orden del contexto");
assert.ok(fn.includes("PRÓXIMO PARTIDO DEL EQUIPO CITADO"), "cabecera declarada");
assert.ok(fn.includes("no consta ningún partido próximo"), "sin dato no se inventa");
assert.ok(fn.includes("no elijas uno solo"), "Madrid a secas da cada equipo");
assert.ok(fn.includes("duelo entre los equipos citados"), "duelo entre citados");
assert.ok(fn.includes("hora por confirmar, no inventes la hora"), "hora BDFutbol no se inventa");

// Como funciona la comunidad: respuesta determinista con reglas reales.
assert.ok(fn.includes("como subo de nivel"), "intencion de nivel");
assert.ok(fn.includes("monedero único de puntos"), "monedero de comunidad");
assert.ok(fn.includes("check-in y racha semanal"), "check-in y racha");
assert.ok(fn.includes("tiempo activo en la web"), "puntos por tiempo activo");
assert.ok(fn.includes("Canterano a Aficionado, Hincha, Ultra, Referente, Leyenda, Inmortal y Mito"),
  "niveles reales");
assert.ok(fn.includes("ranking de la comunidad"), "ranking de comunidad");
// La ruleta sigue ganando si la pregunta es de la ruleta.
assert.ok(fn.indexOf("La ruleta diaria está") < fn.indexOf("La comunidad de Pelota Caliente funciona"),
  "ruleta antes que comunidad");

// Baloncesto sin inventar: el finde y el dia citado tambien son
// intencion de datos y caen en el corte determinista.
const basketIntent = fn.slice(fn.indexOf("const basketDataIntent"), fn.indexOf("if (basketDataIntent)"));
for (const word of ["finde", "fin de semana", "sabado", "domingo", "esta semana"]) {
  assert.ok(basketIntent.includes(word), `basketDataIntent incluye ${word}`);
}
assert.ok(fn.includes("solo tengo noticias ahora mismo, no marcadores, horarios ni clasificaciones"),
  "rechazo determinista de baloncesto");
assert.ok(fn.includes("if (isBasketQuestion(question)) return \"\";"),
  "proximo partido no inventa baloncesto");

console.log("agente-ia-juegos-cache.test.js OK");
