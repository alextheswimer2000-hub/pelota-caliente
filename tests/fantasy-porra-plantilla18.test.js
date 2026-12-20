// Fantasy plantilla 18 + Porra: regresiones estáticas (sin red).
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const fantasy = (fs.readFileSync(path.join(root, "fantasy.html"), "utf8")+fs.readFileSync(path.join(root, "fantasy.css"), "utf8")+fs.readFileSync(path.join(root, "fantasy.js"), "utf8"));
const porra = ["porra.html","porra.css","porra.js"].map((f)=>fs.readFileSync(path.join(root,f),"utf8")).join("\n"); /* v92 */

// El mercado no debe decir "plantilla completa" con 11: son 18 (11+7).
assert.ok(!fantasy.includes("Ya tienes 11 futbolistas"), "sin mensaje obsoleto de 11");
assert.ok(fantasy.includes("Plantilla completa · 18/18"));
assert.ok(fantasy.includes("Once cubierto · banquillo "), "fase banquillo 11-17");
assert.ok(fantasy.includes("rosterRows.length>=18"), "tope 18 en cliente");

// Panel aleatorio/desde cero: solo sesión + plantilla vacía, presupuesto real.
assert.ok(fantasy.includes('pcStart.classList.toggle("hide",!session||rosterRows.length>0)'));
assert.ok(fantasy.includes('$("pcStartBudget")'), "presupuesto real en panel inicio");
assert.ok(fantasy.includes('db.rpc("fantasy_random_team"'), "aleatorio en servidor");

// Botón fichar explica el bloqueo.
assert.ok(fantasy.includes('"PLANTILLA LLENA"') && fantasy.includes('"SIN PRESUPUESTO"'));

// Porra: relleno aleatorio solo en vacías abiertas y sin guardar solo;
// el guardado sigue siendo RPC del servidor.
assert.ok(porra.includes('id="fillRandom"'));
assert.ok(porra.includes('new Date(card._match.kickoff)<=new Date()'), "no rellena cerradas");
assert.ok(porra.includes('h.value.trim()!==""||a.value.trim()!==""'), "no pisa pronósticos");
assert.ok(porra.includes('db.rpc("porra_submit"'), "guardado en servidor");
assert.ok(!porra.includes("porra_predictions\").insert"), "sin insert directo");

// Resumen propio en el ranking.
assert.ok(porra.includes('id="myRankSummary"'));
assert.ok(porra.includes("myPos+\"º con \""), "puesto propio con empates");
assert.ok(porra.includes("Quedaste"), "ranking semana pasada etiquetado");

console.log("fantasy-porra-plantilla18: OK");
