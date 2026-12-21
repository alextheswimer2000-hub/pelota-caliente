// Auditoría Basket Arena / Fantasy / Modo Carrera (tanda tras #179).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const basket = (fs.readFileSync("basket-arena.html", "utf8")+fs.readFileSync("basket-arena.css", "utf8")+fs.readFileSync("basket-arena.js", "utf8"));
const fantasy = (fs.readFileSync("fantasy.html", "utf8")+fs.readFileSync("fantasy.css", "utf8")+fs.readFileSync("fantasy.js", "utf8"));
// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const carrera = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js", "modo-carrera-arranque.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
const migration = fs.readFileSync(
  "supabase/migrations/20261219260000_juegos_auditoria.sql", "utf8");

// Basket: solo se reintentan fallos transitorios de registro de tiro.
const start = basket.indexOf("function pcShotRpcRetryable");
assert.notEqual(start, -1, "helper de reintentos presente");
const end = basket.indexOf("function queueShotRpc", start);
const ctx = {};
vm.runInNewContext(basket.slice(start, end) + "\nthis.f=pcShotRpcRetryable;", ctx);

test("Basket: rechazo de validación del servidor no se reintenta", () => {
  assert.equal(ctx.f({ message: "Ritmo de tiros no válido." }), false);
  assert.equal(ctx.f({ message: "La partida ha caducado." }), false);
  assert.equal(ctx.f({ message: "Confirmación de canasta fuera de tiempo." }), false);
  assert.equal(ctx.f({ message: "Secuencia de tiro no válida.", code: "P0001" }), false);
});

test("Basket: fallo de red sí se reintenta", () => {
  assert.equal(ctx.f(new Error("Failed to fetch")), true);
  assert.equal(ctx.f({ message: "Service Unavailable", code: "503" }), true);
});

test("Basket: lanzamiento con teclado comparte física y registro", () => {
  assert.ok(basket.includes('tabindex="0"'), "canvas enfocable");
  assert.ok(basket.includes("function launchBall(aimPointX,aimPointY)"), "lanzamiento compartido");
  assert.ok(basket.includes("launchBall(p.x,p.y)"), "puntero usa el compartido");
  assert.ok(basket.includes("launchBall(aim.x,aim.y)"), "teclado usa el compartido");
  assert.ok(basket.includes("e.key==='ArrowLeft'"), "flechas apuntan");
  assert.ok(basket.includes("registerShotOnServer(shots,false)"), "registro en servidor intacto");
});

test("Fantasy: barra inferior respeta safe-area", () => {
  assert.ok(fantasy.includes("bottom:calc(10px + env(safe-area-inset-bottom))"));
  assert.ok(fantasy.includes("padding-bottom:calc(92px + env(safe-area-inset-bottom))"));
});

test("Fantasy servidor: formación, puestos y posición validados en BD", () => {
  assert.ok(migration.includes("puesto fuera de la formación"));
  assert.ok(migration.includes("Cada titular debe jugar en la posición de su puesto"));
  assert.ok(migration.includes("when '4-2-3-1' then 1"));
});

test("Fantasy servidor: equipo aleatorio con portero suplente", () => {
  assert.ok(migration.includes("array['POR','DEF','MED','DEL'] loop"));
  assert.ok(migration.includes("when 'POR' then 1 when 'DEF' then 2 when 'MED' then 2 else 2"));
});

test("Carrera servidor: marcador y taquilla acotados, sin nulos", () => {
  assert.ok(migration.includes("p_scored is null"));
  assert.ok(migration.includes("p_scored > 20"));
  assert.ok(migration.includes("coalesce(p_gate_revenue,0) > 500000"));
  assert.ok(migration.includes("Esta partida no es tuya"));
});

test("Servidor: funciones de trigger fuera de la API RPC", () => {
  for (const fn of ["validate_fantasy_lineup()", "validate_fantasy_bench()",
                    "fantasy_snapshot_next_round()", "guard_fantasy_round_window()"]) {
    assert.ok(migration.includes(
      `revoke all on function public.${fn} from public, anon, authenticated;`), fn);
  }
});

test("Carrera apaisado: safe-area, móvil estrecho y puerta con foco atrapado", () => {
  assert.ok(carrera.includes('id="pc-landscape-audit"'));
  assert.ok(carrera.includes("env(safe-area-inset-left)"));
  assert.ok(carrera.includes("@media (orientation:landscape) and (max-width:880px)"));
  assert.ok(carrera.includes("grid-template-columns:132px minmax(0,1fr)"));
  assert.ok(carrera.includes('e.key==="Escape"'), "Escape sigue en vertical");
  assert.ok(carrera.includes("body.career-game-active #pcBottomNav"),
    "la navegación global no se oculta fuera de la partida");
});
