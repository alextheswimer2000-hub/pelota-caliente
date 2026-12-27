const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const sw = fs.readFileSync("sw.js", "utf8");
const hubCss = fs.readFileSync("modo-carrera-hub.css", "utf8");
const css = hubCss.slice(hubCss.indexOf('id="pc-hub-compacto"'));

test("barra superior fina unica: escudo, club, presupuesto y Continuar", () => {
  assert.ok(css.includes('grid-template-rows:54px minmax(0,1fr)'), "fila superior de 54px");
  assert.ok(css.includes('grid-template-areas:"rail top" "rail content"'), "una sola barra, sin panel-head apilado");
  assert.ok(html.includes('class="pc-top-continue" id="pcContinue">CONTINUAR'), "Continuar en la barra");
  assert.ok(html.includes("PRESUPUESTO"), "presupuesto en la barra");
  assert.ok(html.includes("career-club-crest-big"), "escudo en la barra");
  assert.ok(css.includes("#careerWorkspace>.panel-head{grid-area:rail"), "musica/cerrar al pie del rail");
  assert.ok(html.includes('id="careerMusicToggle"') && html.includes('id="closeWorkspace"'), "musica y cerrar no se pierden");
});

test("feed desde el primer pantallazo: tareas, proximo, bandeja, competiciones, traspasos, instalaciones, foco", () => {
  const orden = [
    ".pc-tasks{order:2}",
    ".career-game-dashboard{order:3}",
    ".career-shortcuts-a{order:4}",
    ".career-mini-league{order:5}",
    ".career-shortcuts-b{order:6}",
    ".pc-foco{order:7}",
    ".career-game-hero{order:9}",
    ".career-players-feature{order:10}",
  ];
  for (const regla of orden) assert.ok(css.includes(regla), regla);
  assert.ok(html.includes('career-shortcuts-a"><button data-go-tab="inbox"'), "bandeja/despacho en atajos A");
  assert.ok(html.includes('data-go-tab="market"'), "traspasos");
  assert.ok(html.includes('data-go-tab="facilities"'), "instalaciones");
  assert.ok(!css.includes("clamp(210px,30vh,330px)"), "el hero grande ya no empuja el feed");
  assert.ok(css.includes(".career-game-hero{min-height:104px"), "hero en banda fina");
});

test("alineacion fija a la derecha desde la primera fila, sin pago", () => {
  assert.ok(css.includes(">.pc-lineup-pitch-panel{grid-column:2;grid-row:1/span 20;position:sticky"), "once fijo derecha");
  // Sin comentarios: el CSS explica que el once va donde SM27 pone
  // pago/anuncios; lo que no debe existir es UI de pago o anuncios.
  const cssSinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/premium|pago|anuncio/i.test(cssSinComentarios), "sin pago ni anuncios");
});

test("apaisado movil tumbado y ordenador, rail difuminado, cartas intactas", () => {
  assert.ok(css.includes("@media (min-width:1100px),(orientation:landscape) and (min-width:700px)"), "ordenador + tumbado");
  assert.ok(css.includes("@media (orientation:landscape) and (max-height:520px)"), "tumbado de poca altura");
  assert.ok(html.includes("backdrop-filter:blur(18px)"), "rail difuminado");
  assert.ok(html.includes("pcPlayerFace(p,club)"), "cartas con cara en el once");
  assert.ok(html.includes('pcKitSvg(club,"home")') && html.includes('pcKitSvg(club,"away")'), "equipaciones en la barra");
  assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 84, "SW v84 o posterior");
});
