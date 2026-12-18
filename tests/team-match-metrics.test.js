const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("equipo.html", "utf8");
const start = html.indexOf("const metricLabels={");
const end = html.indexOf("async function loadTeamMatchHistory", start);
assert.notEqual(start, -1, "No se encuentra el parser de métricas");
assert.notEqual(end, -1, "No se encuentra el final del parser");
const parserSource = html.slice(start, end) + "\nthis.matchMetrics = matchMetrics;";
const context = {};
vm.runInNewContext(parserSource, context);

const teamStats = {
  stats: [
    { name: "Possession", home: "61%", away: "39%", format_type: "integerWithPercentage" },
    { name: "Shots", home: "14", away: "8", format_type: "integer" },
    { name: "Shots on target", home: "6", away: "3", format_type: "integer" },
    { name: "Corners", home: "7", away: "2", format_type: "integer" }
  ]
};
const advanced = [
  { possession_value: { xt_total: 1.24 }, passing: { passes: 512, pass_accuracy: 0.91, ppda: 8.7 } },
  { possession_value: { xt_total: 0.68 }, passing: { passes: 301, pass_accuracy: 0.79, ppda: 14.2 } }
];

test("muestra métricas del local desde el formato comparativo de PitchAPI", () => {
  const metrics = context.matchMetrics({
    team_side: "home",
    team_stats: { response: teamStats },
    advanced_stats: { response: advanced, side_index: 0 }
  });
  const values = Object.fromEntries(metrics.map(x => [x.label, x.value]));
  assert.equal(values["Posesión"], "61%");
  assert.equal(values["Tiros"], "14");
  assert.equal(values["Tiros a puerta"], "6");
  assert.equal(values["Córneres"], "7");
  assert.equal(values["Valor de posesión (xT)"], "1.24");
  assert.equal(values["Precisión de pase"], "0.91");
  assert.equal(values["PPDA"], "8.7");
});

test("muestra las métricas del visitante sin intercambiar local y visitante", () => {
  const metrics = context.matchMetrics({
    team_side: "away",
    team_stats: { response: teamStats },
    advanced_stats: { response: advanced, side_index: 1 }
  });
  const values = Object.fromEntries(metrics.map(x => [x.label, x.value]));
  assert.equal(values["Posesión"], "39%");
  assert.equal(values["Tiros"], "8");
  assert.equal(values["Tiros a puerta"], "3");
  assert.equal(values["Córneres"], "2");
  assert.equal(values["Valor de posesión (xT)"], "0.68");
  assert.equal(values["Precisión de pase"], "0.79");
  assert.equal(values["PPDA"], "14.2");
});
