// Carrera tras #347: en vertical tareas y foco vuelven al
// feed del hub SM27-PC; tumbado y ordenador intactos. SW v155.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const css = fs.readFileSync("modo-carrera-hub.css", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");
const bloque = css.slice(css.indexOf("SM27-PC tras347"));

test("vertical: tareas y foco visibles con area propia", () => {
  assert.match(bloque, /@media\(max-width:699px\)/);
  assert.match(bloque, /"shortcuts-b" "tasks" "foco"/);
  assert.match(bloque, />\.pc-tasks\{\s*grid-area:tasks;display:flex!important/);
  assert.match(bloque, />\.pc-foco\{\s*grid-area:foco;display:flex!important/);
});

test("sin pago ni anuncios y SW v155 o posterior", () => {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/premium|pago|anuncio/i.test(sinComentarios));
  assert.match(sw, /v155:/);
  assert.ok(
    Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 155);
});
