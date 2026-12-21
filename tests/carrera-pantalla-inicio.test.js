const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const carrera = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js", "modo-carrera-arranque.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const sw = fs.readFileSync("sw.js", "utf8");

test("pantalla de inicio impactante: logo, titulo y jugadores grandes", () => {
  assert.ok(carrera.includes('class="hero pc-title"'), "pantalla titulo");
  assert.ok(carrera.includes("pc-title-brand"), "logo en la pantalla");
  assert.ok(carrera.includes("PELOTA <b>CALIENTE</b>"), "marca");
  assert.ok(carrera.includes("<h1>Modo<br><em>Carrera</em></h1>"), "titulo grande");
  const cards = carrera.match(/pc-title-card (?:side|center)/g) || [];
  assert.equal(cards.length, 3, "tres jugadores grandes");
  // Cartas con el color segun media de siempre (mismos tiers que el juego).
  assert.ok(carrera.includes("pc-title-card center pc-tier-icon"), "icono 90+");
  assert.ok(carrera.includes("pc-title-card side pc-tier-elite"), "elite 85+");
  assert.ok(carrera.includes("pc-title-card side right pc-tier-gold"), "oro 75+");
  assert.ok(carrera.includes("CARTAS SEGÚN MEDIA"), "leyenda de tiers");
});

test("menu de inicio: Continuar, Crear partida y Cargar partida", () => {
  assert.ok(carrera.includes('data-pc-start="continue"'), "continuar");
  assert.ok(carrera.includes("<b>Continuar</b>"), "continuar visible");
  assert.ok(carrera.includes("<b>Crear partida</b>"), "crear visible");
  assert.ok(carrera.includes('data-pc-start="load"'), "cargar");
  assert.ok(carrera.includes("<b>Cargar partida</b>"), "cargar visible");
  // Las opciones de siempre no desaparecen (modo jugador/desafio).
  assert.ok(carrera.includes('data-pc-start="create"'), "otras opciones");
  assert.ok(carrera.includes('id="createSave"'), "crear en la pagina sigue");
  assert.ok(carrera.includes('id="saveList"'), "guardados siguen");
});

test("Continuar entra directo a la ultima partida sin tocar guardados", () => {
  assert.ok(carrera.includes('id="pcContinueSub"'), "subtitulo de continuar");
  assert.ok(
    carrera.includes('document.querySelector("#saveList .pc-save-open")'),
    "abre la partida mas reciente de la lista",
  );
  assert.ok(
    carrera.includes('open.className="btn secondary pc-save-open"'),
    "boton de abrir marcado",
  );
  assert.ok(
    carrera.includes("open.addEventListener(\"click\",()=>openCareer(s.id))"),
    "mismo flujo de apertura de siempre",
  );
  assert.ok(
    carrera.includes('continueSub.textContent=(latestClubName?latestClubName+" · ":"")+data[0].save_name'),
    "continuar muestra club y nombre de tu partida",
  );
  assert.ok(
    carrera.includes('"Sin partida guardada: crea la primera"'),
    "sin partida lo dice claro",
  );
});

test("apaisado en ordenador y movil tumbado, apilado en vertical", () => {
  assert.ok(
    carrera.includes(
      "grid-template-columns:minmax(330px,.92fr) minmax(0,1.08fr)",
    ),
    "menu a la izquierda y jugadores a la derecha",
  );
  assert.ok(
    carrera.includes("@media(orientation:landscape) and (max-height:560px)"),
    "compacto en movil tumbado",
  );
  assert.ok(
    carrera.includes("@media(max-width:760px) and (orientation:portrait)"),
    "vertical apila sin perder el menu",
  );
  assert.ok(
    carrera.includes("@media(prefers-reduced-motion:reduce){.pc-title-card"),
    "sin animacion si se pide",
  );
  assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=73, "SW renovado");
});
