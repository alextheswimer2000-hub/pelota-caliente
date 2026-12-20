const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("equipo.js", "utf8") /* v91: parser en JS cacheable */;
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


const realisticStats = {
  periods: [{
    groups: [
      { group_name: "Discipline", items: [
        { key: "fouls", title: "Fouls committed", home: "18", away: "13" },
        { key: "yellow_cards", title: "Yellow cards", home: "1", away: "2" }
      ]},
      { group_name: "Expected goals (xG)", items: [
        { key: "expected_goals", title: "Expected goals (xG)", home: "2.60", away: "1.28" },
        { key: "expected_goals_non_penalty", title: "xG non-penalty", home: "1.81", away: "1.28" }
      ]},
      { group_name: "Shots", items: [
        { key: "total_shots", title: "Total shots", home: "21", away: "13" },
        { key: "ShotsOnTarget", title: "Shots on target", home: "6", away: "4" }
      ]},
      { group_name: "Top stats", items: [
        { key: "corners", title: "Corners", home: "11", away: "7" },
        { key: "BallPossesion", title: "Ball possession", home: "53", away: "47" }
      ]}
    ]
  }]
};
const realisticAdvanced = {
  teams: [
    { team: { name: "Espanyol" }, passing: { passes: 457, pass_accuracy: 84.5 }, defending: { ppda: 10.96 }, possession_value: { xt_total: 0.5 } },
    { team: { name: "Celta Vigo" }, passing: { passes: 407, pass_accuracy: 81.1 }, defending: { ppda: 12.52 }, possession_value: { xt_total: 0.7123 } }
  ]
};

test("prioriza métricas importantes y reconoce alias camelCase del payload real de PitchAPI", () => {
  const metrics = context.matchMetrics({
    team_side: "home",
    team_stats: { response: realisticStats },
    advanced_stats: { response: realisticAdvanced, side_index: 0 }
  });
  const values = Object.fromEntries(metrics.map(x => [x.label, x.value]));
  assert.equal(values["Posesión"], "53");
  assert.equal(values["Tiros a puerta"], "6");
  assert.equal(values["Córneres"], "11");
  assert.equal(values["Goles esperados (xG)"], "2.60");
  assert.equal(values["Precisión de pase"], "84.5");
  assert.equal(values["PPDA"], "10.96");
  assert.equal(values["Valor de posesión (xT)"], "0.5");
  assert.ok(metrics.length <= 12);
});
