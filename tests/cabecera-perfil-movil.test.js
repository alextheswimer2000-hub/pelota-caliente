/* Cabecera de perfil compacta en todas las páginas y juegos.
   Ejecutar: node tests/cabecera-perfil-movil.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));

/* Todas las páginas (menos la 404, sin cabecera, y crear-partida, pantalla
   de juego apaisada solo para crear la partida) cargan cuenta.js una vez:
   es quien inyecta/pinta el chip de perfil en la cabecera. */
for (const page of pages) {
  const html = read(page);
  assert.strictEqual(
    html.split("cuenta.js").length - 1,
    page === "404.html" || page === "crear-partida.html" ? 0 : 1,
    page + " carga cuenta.js exactamente una vez");
}

/* Juegos con chip propio en cabecera o panel. */
for (const page of ["juegos.html", "porra.html", "basket-arena.html", "modo-carrera.html", "fantasy.html"])
  assert(read(page).includes("data-pc-identity"), page + " con chip de identidad");

const cuenta = read("cuenta.js");
/* Inyección en cabecera cuando la página no trae chip (Fantasy, marcadores…). */
assert(cuenta.includes("ensureHeaderChip"), "cuenta inyecta el chip en la cabecera");
assert(cuenta.includes('document.getElementById("account-open")'),
  "la portada conserva su botón de cuenta como chip");
/* Username elegido validado: nunca el correo. */
assert(cuenta.includes("!USERNAME_RE.test(String(username).trim())"),
  "username de profiles validado antes de pintarlo");
assert(!cuenta.includes("user.email"), "cuenta nunca pinta el correo");
/* Escudos favoritos junto al nombre y puntos debajo. */
assert(cuenta.includes("favorite_team_ids,favorite_team_id"), "lee los favoritos de profiles");
assert(cuenta.includes('.from("career_clubs")'), "escudos desde career_clubs");
assert(cuenta.includes("pc-id-crests") && cuenta.includes("pc-id-balance"),
  "chip con escudos y saldo");
assert(cuenta.indexOf("row.append(name, crests)") < cuenta.indexOf("meta.append(row, balance)"),
  "nombre+escudos arriba, puntos debajo");
/* Compacto en móvil y logo visible: chip acotado, cabecera sin salto. */
assert(cuenta.includes("@media(max-width:720px)"), "reglas móviles de cabecera");
assert(cuenta.includes("max-width:47vw"), "chip móvil acotado, no tapa el logo");
assert(cuenta.includes("flex-wrap:nowrap"), "cabecera en una fila");
assert(cuenta.includes("text-overflow:ellipsis"), "username largo con elipsis");
/* Sin sesión no se descarga supabase-js solo para pintar «Acceder». */
assert(!cuenta.includes('document.querySelector("[data-pc-identity]")) loadLibrary()'),
  "anónimo no descarga la librería de cuentas");

/* Respaldos de juegos/portada tampoco pintan correo como nombre. */
for (const page of ["index.html", "fantasy.html", "modo-carrera.html", "basket-arena.html"])
  assert((read(page)+(page==="index.html"?read("portada.js"):page==="fantasy.html"?read("fantasy.js"):page==="basket-arena.html"?read("basket-arena.js"):read("modo-carrera.js"))).includes("[A-Za-z0-9_.-]{3,24}"), page + " valida el nombre público");

assert(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 55, "caché PWA renovada");

/* Fantasy mantiene el mismo recorrido principal en móvil que en escritorio,
   con cinco destinos visibles y sin ocultar Inicio ni Más. */
const fantasyHtml = read("fantasy.html");
const mobileNav = fantasyHtml.match(/<nav class="pc-fantasy-bottom"[\s\S]*?<\/nav>/)?.[0] || "";
for (const [href, label] of [["#pcStartPanel","Inicio"],["#marketPanel","Mercado"],["#squadPanel","Equipo"],["#leaguePanel","Tabla"],["#transferHistoryPanel","Más"]]) {
  assert(mobileNav.includes(`href="${href}"`) && mobileNav.includes(`<span>${label}</span>`),
    `Fantasy móvil incluye ${label}`);
}
assert((mobileNav.match(/<a\s/g) || []).length === 5, "Fantasy móvil muestra exactamente cinco secciones");

assert(fantasyHtml.includes("grid-template-columns:repeat(3,minmax(0,1fr))!important;overflow:visible!important"),
  "Fantasy móvil presenta navegación completa en cuadrícula sin scroll horizontal");
assert(fantasyHtml.includes("@media(max-width:360px){.dashboard-nav{grid-template-columns:repeat(2,minmax(0,1fr))!important}}"),
  "navegación Fantasy adaptable a pantallas estrechas");

const basketCss = read("basket-arena.css");
assert(basketCss.includes(".topright{min-width:0;max-width:68%;gap:6px;justify-content:flex-end;flex-wrap:wrap}"),
  "Basket Arena adapta el bloque de cuenta y saldo a móvil");
assert(basketCss.includes(".arena-tools{min-width:0;max-width:100%;gap:5px;flex-wrap:wrap;justify-content:flex-end}"),
  "controles de juego no desbordan la cabecera en móvil");
assert(basketCss.includes("@media(max-width:360px){.top{align-items:center}"),
  "cabecera Basket Arena adaptada a móviles estrechos");

/* El selector de métricas de jugadores debe mostrar todas las opciones
   sin carrusel horizontal en móvil. */
const playerStatsCss = read("estadisticas-jugadores.css");
assert(playerStatsCss.includes(".tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))"),
  "métricas de jugadores en cuadrícula móvil");
assert(playerStatsCss.includes("overflow:visible;max-width:100%"),
  "selector completo sin recorte horizontal");
assert(playerStatsCss.includes("@media(max-width:360px){.tabs{grid-template-columns:repeat(2,minmax(0,1fr))"),
  "selector adaptable a móviles estrechos");

console.log("cabecera-perfil-movil: OK");
