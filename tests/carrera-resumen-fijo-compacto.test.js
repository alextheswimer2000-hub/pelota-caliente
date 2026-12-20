const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const css = fs.readFileSync("modo-carrera-hub.css", "utf8");
const js = fs.readFileSync("modo-carrera.js", "utf8");
const summary = css.slice(css.lastIndexOf("Resumen fijo y compacto"));

test("resumen fijo: el panel no necesita desplazamiento vertical", () => {
  assert.match(summary, /overflow:hidden!important/);
  assert.match(summary, /overscroll-behavior:none/);
  assert.match(summary, /height:100%/);
});

test("once compacto: muestra la media de cada jugador", () => {
  assert.match(summary, /\.pc-lineup-ovr[^}]*font-size:11px/);
  assert.match(js, /class="pc-lineup-ovr"/);
  assert.match(summary, /\.pc-lineup-player \.pc-face[^}]*height:36px/);
});

test("accesos de entrenamiento, cantera e instalaciones permanecen en el resumen", () => {
  for (const tab of ["training", "academy", "facilities", "market", "contracts", "calendar"]) {
    assert.ok(js.includes('data-go-tab="' + tab + '"'), "falta acceso " + tab);
  }
  assert.match(summary, /career-shortcuts-a/);
  assert.match(summary, /career-shortcuts-b/);
});

test("resumen compacto adapta una columna en móvil y desactiva animaciones", () => {
  assert.match(summary, /@media\(max-width:699px\)/);
  assert.match(summary, /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(summary, /prefers-reduced-motion:reduce/);
});
