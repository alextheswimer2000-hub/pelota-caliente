// Carrera tras #350: en vertical directiva, avisos, estado de
// plantilla y racha vuelven al feed; tumbado y ordenador intactos.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const css = fs.readFileSync("modo-carrera-hub.css", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");
const bloque = css.slice(css.indexOf("SM27-PC tras350"));

test("vertical: directiva/avisos/plantilla/racha con area propia", () => {
  assert.match(bloque, /@media\(max-width:699px\)/);
  assert.match(bloque, /"tasks" "foco" "board" "alerts" "squad" "streak"/);
  assert.match(bloque, />\.pc-board\{\s*grid-area:board;display:block!important/);
  assert.match(bloque, />\.pc-alerts\{\s*grid-area:alerts;display:block!important/);
  assert.match(bloque, />\.pc-squad-status\{\s*grid-area:squad;display:block!important/);
  assert.match(bloque, />\.pc-streak\{\s*grid-area:streak;display:block!important/);
});

test("sin pago ni anuncios y SW v157 o posterior", () => {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/premium|pago|anuncio/i.test(sinComentarios));
  assert.ok(
    Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 157);
});
