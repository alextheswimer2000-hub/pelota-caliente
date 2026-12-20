const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const sw = fs.readFileSync("sw.js", "utf8");
const identidadSrc = fs.readFileSync("carrera-identidad.js", "utf8");

test("Continuar y Cargar llevan escudo y equipacion del club guardado", () => {
  assert.ok(html.includes('id="pcContinueIdentity"'), "hueco identidad Continuar");
  assert.ok(html.includes('id="pcLoadIdentity"'), "hueco identidad Cargar");
  assert.ok(html.includes('id="pcLoadSub"'), "subtitulo Cargar con recuento");
  assert.ok(html.includes("starting_club_id:settings->>starting_club_id"),
    "club elegido leido de la partida sin bajar todo settings");
  assert.ok(html.includes('db.from("career_clubs").select("id,name,short_name,logo_url")'),
    "escudo del catalogo para las partidas");
  assert.ok(html.includes("pcCrestMarkup(club)") && html.includes('pcKitSvg(club,"home")')
    && html.includes('pcKitSvg(club,"away")'), "escudo + local + visitante");
  assert.ok(html.includes("identity.className=\"pc-save-identity\""), "identidad en cada guardada");
  assert.ok(html.includes("clearSaveIdentity()"), "sin sesion/partidas no queda identidad vieja");
});

test("partido en vivo: caras con identidad y equipacion local/visitante", () => {
  assert.ok(html.includes("const matchFace="), "cara de momento con club");
  assert.ok(html.includes("pcPlayerFace(item.player,m.userClub"), "destacados en vivo");
  assert.ok(html.includes("pcPlayerFace(p,m.userClub"), "sustituciones");
  assert.ok(html.includes("pcPlayerFace(p,club,{kitVariant:kitVariantOf(club)"),
    "alineaciones broadcast con su equipacion");
  assert.ok(html.includes('pcKitSvg(m.home,"home")') && html.includes('pcKitSvg(m.away,"away")'),
    "equipacion en marcador e informe");
  assert.ok(html.includes("const reportFace="), "MVP y valoraciones con cara/escudo/equipacion");
  assert.ok(html.includes("pc-event-club"), "escudo y equipacion en la cronica");
  assert.ok(html.includes('pcHydrateFaces($("workspaceContent"))'), "caras libres hidratadas en vivo");
});

test("cantera y resto de superficies con cara/escudo/equipacion", () => {
  assert.ok(html.includes("pcPlayerFace(p,club,{fallbackHtml:playerAvatar(p)||undefined})"),
    "cantera/contratos: avatar ficticio o cara libre dentro de la carta");
  assert.ok(html.includes("pcPlayerFace(p,opponent"), "claves del rival");
  assert.ok(html.includes("pcPlayerFace(p,currentCareer.managerClub"), "entrenamiento");
  assert.ok(html.includes("pcPlayerFace(row.player,rowClub"), "estadisticas");
  assert.ok(html.includes("pcPlayerFace(m.player,clubById.get(m.player.club_id)"), "despacho");
  assert.ok(html.includes("pcPlayerFace(p,clubById.get(p.club_id)"), "scouting");
  assert.ok(html.includes('pcKitSvg(homeClub,"home")') && html.includes('pcKitSvg(awayClub,"away")'),
    "calendario con equipaciones");
  assert.ok(html.includes('pcKitSvg(r,"home")'), "clasificacion con equipacion");
});

test("repintado en vivo sin repetir consultas de caras", () => {
  assert.ok(identidadSrc.includes("pcFaceInFlight"), "dedupe de resoluciones en curso");
  assert.ok(identidadSrc.includes("pcFaceObserved"), "observador sin nodos desconectados");
});

test("SW renovado a v81", () => {
  assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 81);
});
