// Carrera tras #357: el overview tumbado/ordenador tenia
// overflow:visible (tras332) dentro del workspace fijo con
// overflow:hidden y fila minmax(0,1fr): el feed de 13 filas supera
// el alto visible y su final quedaba recortado e inalcanzable, y el
// once sticky no se fijaba sin contenedor de scroll. Ahora el feed
// tiene scroll propio y el once queda fijo a la derecha.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const css = fs.readFileSync("modo-carrera-hub.css", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");
const bloque = css.slice(css.indexOf("SM27-PC tras357"));

test("overview >=700px: scroll propio del feed, sin recorte", () => {
  assert.match(bloque, /@media\(min-width:700px\)/);
  assert.match(bloque, /#workspaceContent\[data-tab="overview"\]\{[^}]*height:100%!important/);
  assert.match(bloque, /overflow-y:auto!important/);
  assert.match(bloque, /overflow-x:hidden!important/);
  assert.match(bloque, /overscroll-behavior:contain/);
});

test("once fijo a la derecha dentro del scroll y SW v160+", () => {
  assert.match(bloque, />\.pc-lineup-pitch-panel\{[^}]*top:0;max-height:calc\(100dvh - 76px\)/);
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/premium|pago|anuncio/i.test(sinComentarios));
  assert.ok(
    Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 160);
});
