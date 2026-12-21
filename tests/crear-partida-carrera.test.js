const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Crear partida partido (v103): conjunto HTML+CSS+JS.
const crear = ["crear-partida.html", "crear-partida.css", "crear-partida.js"]
  .map((f) => fs.readFileSync(f, "utf8")).join("\n");
// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const carrera = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const sw = fs.readFileSync("sw.js", "utf8");

test("Crear partida en el menu de inicio abre la pagina propia", () => {
  assert.ok(
    carrera.includes(
      '<a class="pc-start-item pc-create-game-link" href="./crear-partida.html">',
    ),
    "enlace a crear-partida.html",
  );
  assert.ok(carrera.includes("<b>Crear partida</b>"), "opcion grande del menu");
  // El menu de siempre no desaparece: crear desde la pagina principal sigue.
  assert.ok(carrera.includes('id="createSave"'), "crear en la pagina principal sigue");
  assert.ok(carrera.includes('data-pc-start="create"'), "menu principal intacto");
});

test("crear-partida solo pide entrenador, liga y club, sin el resto de la web", () => {
  for (const id of ["coachName", "leagueSelect", "clubGrid", "createGame"]) {
    assert.ok(crear.includes(`id="${id}"`), id);
  }
  assert.ok(crear.includes("NOMBRE DEL ENTRENADOR"), "nombre de entrenador");
  assert.ok(crear.includes(">LIGA<"), "liga");
  assert.ok(crear.includes("Elige tu club"), "club");
  // Sin todo el resto: ni navegacion global, ni cuenta, ni suscripcion,
  // ni agente IA, ni modulos del centro de carrera.
  for (const fuera of [
    "navegacion.js",
    "cuenta.js",
    "suscripcion-compartir.js",
    "agente-ia.js",
    "mis-carreras",
    "careerWorkspace",
    "pcBottomNav",
    "fantasy.html",
  ]) {
    assert.ok(!crear.includes(fuera), "fuera " + fuera);
  }
});

test("crear-partida se juega de lado: apaisado en ordenador y movil tumbado", () => {
  assert.ok(
    crear.includes("grid-template-columns:minmax(270px,360px) minmax(0,1fr)"),
    "tablero de dos columnas apaisado",
  );
  assert.ok(
    crear.includes("@media(orientation:portrait) and (max-width:950px)"),
    "puerta de giro solo en movil vertical",
  );
  assert.ok(crear.includes("cp-portrait-ok"), "puede seguir en vertical");
  assert.ok(crear.includes('screen.orientation.lock("landscape")'), "bloqueo horizontal");
  assert.ok(crear.includes("requestFullscreen"), "pantalla completa antes del bloqueo");
  assert.ok(
    crear.includes("@media(orientation:landscape) and (max-height:520px)"),
    "compacto en movil tumbado",
  );
});

test("la eleccion pasa una sola vez al juego y crea con el flujo de siempre", () => {
  assert.ok(crear.includes('"pc-crear-partida-pendiente"'), "clave de la eleccion");
  assert.ok(crear.includes("competitionSlug:selectedLeague.slug"), "liga elegida");
  assert.ok(crear.includes("clubId:selectedClub.id"), "club elegido");
  assert.ok(crear.includes("coachName"), "entrenador elegido");
  assert.ok(
    crear.includes('location.href="./modo-carrera.html?crear-partida=1"'),
    "entra al juego a crear",
  );
  assert.ok(carrera.includes("async function consumeCreateGameIntent()"), "consumo en el juego");
  assert.ok(carrera.includes("createIntentConsumed"), "se consume una sola vez");
  assert.ok(
    carrera.includes('sessionStorage.removeItem("pc-crear-partida-pendiente")'),
    "la eleccion no se repite",
  );
  assert.ok(carrera.includes("await loadClubs()"), "carga clubes de la liga");
  assert.ok(carrera.includes("await loadClubPreview()"), "carga plantilla del club");
  assert.ok(carrera.includes("await createCareer()"), "crea con el flujo existente");
  assert.ok(
    carrera.includes("coach_name:pendingCoachName"),
    "el nombre de entrenador queda en la partida",
  );
  assert.ok(carrera.includes("creatingCareer"), "sin doble creacion");
});

test("catalogo real de ligas y clubes, sin inventar y con sesion", () => {
  assert.ok(crear.includes('db.from("career_competitions")'), "ligas del catalogo");
  assert.ok(crear.includes('db.from("career_club_competitions")'), "clubes por liga");
  assert.ok(crear.includes("plantillas pendientes"), "ligas sin plantilla bloqueadas");
  assert.ok(crear.includes("signInWithPassword"), "login compacto si no hay sesion");
  assert.ok(!crear.includes("innerHTML"), "sin innerHTML con datos del catalogo");
});

test("cache PWA renovada para que la pagina nueva llegue al movil", () => {
  assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 53, "SW v53 o posterior");
});
