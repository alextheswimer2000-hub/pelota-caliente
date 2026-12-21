// Tanda rendimiento/PWA/movil tras PR #234 (SW v83):
// - calendario, clasificaciones, equipo, equipos,
//   estadisticas-jugadores y crear-partida al patron
//   defer+DOMContentLoaded de Basket/Fantasy/Juegos/Porra: eran las
//   ultimas paginas (fuera de Modo Carrera) que paraban el parser
//   para bajar/ejecutar Supabase+guarda antes de pintar la barra
//   inferior.
// - Paginas legales del pie precacheadas: sin red y sin visita
//   previa abrian la 404.
// - Registro de portada avisa de username reservado (misma lista que
//   cuenta.js/Fantasy/servidor) y el minimo de 8 solo aplica al
//   crear cuenta: el acceso acepta claves antiguas de 6-7, igual que
//   crear-partida ya no exige 6 al entrar.
// Ejecutar: node tests/perf-pwa-movil-235.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"],"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"clasificaciones.html":["clasificaciones.css","clasificaciones.js"],"equipos.html":["equipos.css","equipos.js"],"estadisticas.html":["estadisticas.css","estadisticas.js"],"estadisticas-editoriales.html":["estadisticas-editoriales.css","estadisticas-editoriales.js"],"salud-fuentes.html":["salud-fuentes.css","salud-fuentes.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v93: HTML+CSS+JS */
const ok = (cond, msg) => assert.ok(cond, msg);

const pages = [
  "calendario.html", "clasificaciones.html", "equipo.html",
  "equipos.html", "estadisticas-jugadores.html", "crear-partida.html",
];
for (const page of pages) {
  const html = read(page) + (page === "crear-partida.html" ? read("crear-partida.js") : "");
  ok(html.includes('<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4">'),
    page + ": Supabase con defer");
  ok(html.includes('<script defer src="./supabase-guard.js">'),
    page + ": guarda con defer");
  ok(!html.includes('<script src="https://cdn.jsdelivr.net/npm/@supabase'),
    page + ": sin Supabase bloqueante");
  ok(html.includes('document.addEventListener("DOMContentLoaded",()=>{'),
    page + ": arranque en DOMContentLoaded");
}
const crear = read("crear-partida.html") + read("crear-partida.js");
ok(crear.includes('<script defer src="./carrera-identidad.js">'),
  "crear-partida: carrera-identidad con defer");
ok(!crear.includes("password.length<6"),
  "crear-partida: el acceso no exige minimo de cliente");
ok(crear.includes("Introduce tu correo y tu contraseña para entrar."),
  "crear-partida: mensaje de acceso sin cifra contradictoria");

const index = (read("index.html")+read("portada.css")+read("portada.js"));
ok(index.includes("RESERVED_USERNAMES"), "portada: lista de reservados");
ok(index.includes('accountMode==="signup"&&isReservedUsername(name)'),
  "portada: registro rechaza reservados");
ok(index.includes("Ese nombre de usuario está reservado para Pelota Caliente. Elige otro."),
  "portada: aviso de reservado en espanol");
ok(index.includes("pw.minLength=signup?8:0"),
  "portada: minimo 8 solo al crear cuenta, acceso acepta 6-7");

const sw = read("sw.js");
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 83,
  "SW v83 o posterior");
const shell = sw.slice(sw.indexOf("const APP_SHELL"), sw.indexOf("const CORE_SHELL"));
for (const legal of ["aviso-legal.html", "politica-privacidad.html", "politica-cookies.html"]) {
  ok(shell.includes('"./' + legal + '"'), legal + " precacheada (offline)");
}
for (const game of ["modo-carrera.html", "basket-arena.html", "fantasy.html"]) {
  ok(!shell.includes('"./' + game + '"'), game + " sigue fuera del precache");
}

// Lo que esta tanda no debe romper: directo cada 10 s y contador privado.
const marcadores = read("marcadores.html");
ok(marcadores.includes("liveSoon?10000:60000"), "directo sigue refrescando cada 10 s");
const visitas = read("visitas.js");
ok(!/visitas hoy/i.test(index), "contador de visitas no visible en portada");

console.log("perf-pwa-movil-235: ok");
