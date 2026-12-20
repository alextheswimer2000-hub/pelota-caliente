// Pulido juegos+comunidad (tras PR #101): solo cliente, sin tocar RPC.
// - Ruleta: estilos de giro/ganador aunque la flecha venga en el HTML y
//   botón desactivado sin sesión o con la tirada ya usada.
// - Nombre público nunca es un correo en clasificaciones/ranking.
// - Auth sin doble envío y errores en español (Fantasy/Carrera/Basket).
// - Porra con la navegación común del resto de páginas.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const rewards = read("community-rewards.js");
const styleAt = rewards.indexOf('el("pc-roulette-pointer-style")');
const pointerAt = rewards.indexOf('wrap.querySelector(".community-wheel-pointer")');
assert.ok(styleAt > -1 && pointerAt > styleAt, "estilos de ruleta antes de salir si ya hay flecha");
assert.ok(rewards.includes("INICIA SESIÓN PARA GIRAR"), "ruleta desactivada sin sesión");
assert.ok(rewards.includes("usedToday=true"), "tirada usada bloquea el botón");
assert.ok(rewards.includes("spin_community_daily_roulette"), "premio sigue decidiéndolo el servidor");

const juegos = read("juegos.html");
assert.ok(juegos.includes("publicName(r.player_name)"), "clasificación sin correos");
assert.ok(juegos.includes('aria-pressed="true"'), "pestañas de clasificación accesibles");
assert.ok(juegos.includes("leaderToken"), "respuestas antiguas de clasificación descartadas");

const porra = read("porra.html");
assert.ok(porra.includes('id="pcSiteNav"') && porra.includes("navegacion.js"), "porra con navegación común");
assert.ok(porra.includes("publicName(r.username)"), "ranking de porra sin correos");
assert.ok(porra.includes('type="number"'), "goles como número");
assert.ok(!porra.includes('"⚠ "+error.message'), "sin errores crudos del servidor en porra");
assert.ok(porra.includes("porra_submit"), "guardado sigue validándolo el servidor");

for (const page of ["fantasy.html", "modo-carrera.html"]) {
  const html = read(page)+(page==="fantasy.html"?read("fantasy.js"):read("modo-carrera.js"));
  assert.ok(html.includes("authBusy"), `${page}: auth sin doble envío`);
  assert.ok(html.includes("Correo o contraseña no válidos"), `${page}: error de acceso en español`);
}
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("[A-Za-z0-9_.-]{3,24}"), "fantasy no muestra el correo como nombre (username validado, sin @)");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("$('login').disabled=true"), "basket: login sin doble envío");
assert.ok(basket.includes("includes('@')"), "basket no muestra el correo como nombre");
assert.ok(basket.includes('aria-label="Correo electrónico"'), "basket: campos etiquetados");

assert.ok(/CACHE_NAME\s*=\s*"pelota-caliente-v\d+"/.test(read("sw.js")), "caché versionada");

console.log("juegos-comunidad-pulido.test.js OK");
