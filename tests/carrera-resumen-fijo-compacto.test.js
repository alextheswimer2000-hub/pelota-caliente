const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const css = fs.readFileSync("modo-carrera-hub.css", "utf8");
const js = fs.readFileSync("modo-carrera.js", "utf8");
const summary = css.slice(css.lastIndexOf("Rediseño horizontal en cuadrículas"));

test("resumen de escritorio: distribución horizontal en tres columnas", () => {
  assert.match(summary, /grid-template-columns:minmax\(0,1\.02fr\) minmax\(0,\.92fr\) minmax\(330px,1\.18fr\)/);
  assert.match(summary, /"match form lineup"/);
  assert.match(summary, /"league shortcuts lineup"/);
  assert.match(summary, /overflow:hidden!important/);
});

test("alineación compacta en su propio panel derecho y medias visibles", () => {
  assert.match(summary, /grid-area:lineup/);
  assert.match(summary, /\.pc-lineup-ovr[^}]*font-size:11px/);
  assert.match(js, /class="pc-lineup-ovr"/);
  assert.match(summary, /\.pc-lineup-player \.pc-face[^}]*height:34px/);
});

test("accesos de gestión en cuadrículas sin perder funciones", () => {
  for (const tab of ["training", "academy", "facilities", "market", "contracts", "calendar"]) {
    assert.ok(js.includes('data-go-tab="' + tab + '"'), "falta acceso " + tab);
  }
  assert.match(summary, /career-shortcuts-a/);
  assert.match(summary, /career-shortcuts-b/);
  assert.match(summary, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test("el panel horizontal se adapta a pantallas bajas y respeta movimiento reducido", () => {
  assert.match(summary, /@media\(min-width:700px\) and \(max-height:700px\)/);
  assert.match(summary, /prefers-reduced-motion:reduce/);
});
