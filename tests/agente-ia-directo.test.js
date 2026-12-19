// Agente IA: el directo sale de SportAPI (la fuente de Marcadores) y
// declara su filtro. Regresión: decía "hay 5 en directo" habiendo 19,
// porque solo leía los JSON de ligas principales, y con marcadores
// viejos. Ahora fusiona SportAPI, declara filtro/fuente/recuentos y
// enumera todos con minuto y marcador.
// Ejecutar: node tests/agente-ia-directo.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const fn = fs.readFileSync(
  path.join(__dirname, "..", "supabase/functions/agente-ia/index.ts"), "utf8");

// Fuente completa: live-scores (SportAPI con caché compartida), no solo JSON
assert.ok(fn.includes("/functions/v1/live-scores?date="), "pide el día a live-scores/SportAPI");
assert.ok(fn.includes("fetchSportApiNow()"), "directo de hoy (y ayer de madrugada)");
assert.ok(fn.includes("mergeMatches(site.matches, feed)"), "fusiona SportAPI con lo publicado");
assert.ok(fn.includes("sameTeam(sp.home, m.home)"), "sin duplicados entre fuentes, manda SportAPI");
assert.ok(fn.includes('"Spanish La Liga"') && fn.includes('"Spanish La Liga 2"')
  && fn.includes('"German Bundesliga"'), "nombres de competición de SportAPI reconocidos");
assert.ok(fn.includes('"PENS"'), "tanda de penaltis cuenta como en juego");

// Filtro declarado con recuentos, en directo y en agenda
assert.ok(fn.includes("EN DIRECTO AHORA — FILTRO DECLARADO"), "directo declara filtro");
assert.ok(fn.includes("sin filtrar hay ${allFresh}"), "total sin filtrar junto al filtrado");
assert.ok(fn.includes("NO des este recuento como el total"), "fallback sin SportAPI no finge total");
assert.ok(fn.includes("AGENDA COMPLETA DE"), "agenda con cabecera");
assert.ok(fn.includes("FILTRO DECLARADO: ${filterTxt}"), "agenda declara filtro");
assert.ok(fn.includes("sin filtrar hay ${allDay.length}"), "agenda dice el total sin filtrar");
assert.ok(fn.includes("Nunca des un recuento con filtro como si fuera el total"),
  "el modelo empieza declarando el filtro");

// Precisión: minuto/descanso, lista entera y tokens para enumerarla
assert.ok(fn.includes("minuto ${m.minute}"), "minuto en la línea de partido");
assert.ok(fn.includes("Enuméralos TODOS, agrupados por competición"), "directo entero, sin recorte silencioso");
assert.ok(fn.includes("fresh.slice(0, 40)"), "tope alto y declarado si recorta");
assert.ok(fn.includes("live || agenda.includes"), "tokens para enumerar directo o agenda");
assert.ok(fn.includes("? 900 : 420"), "900 tokens al enumerar");
assert.ok(fn.includes("temperature: 0.2"), "menos inventiva con cifras");

console.log("agente-ia-directo.test.js OK");
