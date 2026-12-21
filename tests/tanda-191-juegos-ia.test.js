// Tanda tras PR #190: juegos/comunidad/agente IA.
// Ejecutar: node tests/tanda-191-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => n === "modo-carrera.html"
  ? ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js", "modo-carrera-arranque.js"].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n")
  : fs.readFileSync(path.join(root, n), "utf8");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("function pcShotRpcRetryable"), "helper reintentos");
assert.ok(basket.includes("pcShotRpcRetryable(error)"), "cola usa el helper");
assert.ok(basket.includes('tabindex="0"'), "canvas enfocable");
assert.ok(basket.includes("function launchBall(aimPointX,aimPointY)"), "lanzamiento compartido");
assert.ok(basket.includes("launchBall(p.x,p.y)"), "puntero usa el compartido");
assert.ok(basket.includes("launchBall(aim.x,aim.y)"), "teclado usa el compartido");
assert.ok(basket.includes("e.key==='ArrowLeft'"), "flechas apuntan");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("bottom:calc(10px + env(safe-area-inset-bottom))"), "fantasy safe-area barra");
assert.ok(fantasy.includes("padding-bottom:calc(92px + env(safe-area-inset-bottom))"), "fantasy safe-area cuerpo");

const carrera = read("modo-carrera.html");
assert.ok(carrera.includes('id="pc-landscape-audit"'), "carrera apaisado audit");
assert.ok(carrera.includes("env(safe-area-inset-left)"), "carrera safe-area lateral");
assert.ok(carrera.includes("@media (orientation:landscape) and (max-width:880px)"), "carrera movil estrecho");
assert.ok(carrera.includes("grid-template-columns:132px minmax(0,1fr)"), "rail 132px");
assert.ok(carrera.includes('e.key==="Escape"'), "Escape sigue en vertical");
assert.ok(carrera.includes("body.career-game-active #pcBottomNav"), "nav global no se oculta fuera de partida");
assert.ok(!/^\s#pcBottomNav,#pcDrawerBtn/m.test(carrera), "sin ocultado global de nav");

const index = (read("index.html")+read("portada.css")+read("portada.js")+read("portada-inicio.css")+read("portada-extra.css")+read("portada-arranque.js"));
assert.ok(index.includes("chatBusy"), "chat sin doble envio");
assert.ok(!index.includes('"No se pudo enviar: "+error.message'), "chat sin error crudo");
assert.ok(index.includes("[A-Za-z0-9_.-]{3,24}"), "chat nombre validado sin correo");

const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("ignore|forget|disregard|override"), "anti-fuga en ingles");
assert.ok(fn.includes("your instructions"), "anti-fuga your instructions");
assert.ok(fn.includes("otherSportData"), "otros deportes sin inventar");
assert.ok(fn.includes("score|scores|standings"), "basket datos en ingles");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 57, "SW v57 o posterior");
console.log("tanda-191-juegos-ia.test.js OK");
