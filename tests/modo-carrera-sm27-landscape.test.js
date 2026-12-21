const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js", "modo-carrera-arranque.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");

// Extrae y ejecuta el helper de tiers tal cual esta en la pagina.
const start = html.indexOf("function pcCardTier(overall)");
assert.notEqual(start, -1, "helper pcCardTier presente");
const end = html.indexOf("async function loadCompetitions", start);
const ctx = {};
vm.runInNewContext(
  html.slice(start, end) + "\nthis.pcCardTier=pcCardTier;this.pcCardTierLabel=pcCardTierLabel;",
  ctx,
);

test("color de carta segun media, sin inventar sin media", () => {
  assert.equal(ctx.pcCardTier(92), "pc-tier-icon");
  assert.equal(ctx.pcCardTier(87), "pc-tier-elite");
  assert.equal(ctx.pcCardTier(80), "pc-tier-gold");
  assert.equal(ctx.pcCardTier(70), "pc-tier-silver");
  assert.equal(ctx.pcCardTier(60), "pc-tier-bronze");
  assert.equal(ctx.pcCardTier(null), "");
  assert.equal(ctx.pcCardTier(0), "");
  assert.equal(ctx.pcCardTierLabel(92), "ICONO 90+");
});

test("tiers aplicados en plantilla, mercado, once tactico y ficha", () => {
  assert.ok(html.includes('class="squad-card \'+pcCardTier(rating)'), "plantilla");
  assert.ok(html.includes('class="market-player-card \'+pcCardTier(p.current_overall)'), "mercado");
  assert.ok(html.includes("pcCardTier(player?.current_overall)"), "once tactico");
  assert.ok(html.includes("pcCardTier(p.current_overall??p.base_overall)"), "ficha");
});

test("once del hub por posiciones 4-3-3 sobre el campo, no top-11", () => {
  assert.ok(html.includes('[["ATT",3],["MID",3],["DEF",4],["POR",1]]'), "filas por linea");
  assert.ok(html.includes("pc-lineup-pitch-panel"), "panel campo");
  assert.ok(html.includes("pc-pitch-row"), "filas del campo");
  assert.ok(!html.includes("const pcXI=[...players]"), "sin top-11 por media");
});

test("shell apaisado en ordenador y movil tumbado, rail lateral difuminado", () => {
  assert.ok(html.includes("@media (min-width:1100px),(orientation:landscape) and (min-width:700px)"), "desktop + landscape");
  assert.ok(html.includes('grid-template-areas:"rail top" "rail content"'), "rail izquierdo y barra superior unica");
  assert.ok(html.includes("#workspaceTabs{grid-area:rail;flex-direction:column"), "menu vertical");
  assert.ok(html.includes("backdrop-filter:blur(18px)"), "menu difuminado");
  assert.ok(html.includes('#workspaceContent[data-tab="overview"]'), "feed hub en dos columnas");
});

test("aviso girar solo movil vertical, con salida y bloqueo con gesto", () => {
  assert.ok(html.includes("@media(orientation:portrait) and (max-width:950px)"), "gate solo movil vertical");
  assert.ok(html.includes("pc-portrait-ok"), "puede seguir en vertical");
  assert.ok(html.includes('id="pcLandscapeBtn"'), "boton jugar en horizontal");
  assert.ok(html.includes('screen.orientation.lock("landscape")'), "bloqueo landscape intentado");
  assert.ok(html.includes("requestFullscreen"), "fullscreen antes del bloqueo");
});
