// Tanda tras PR #161: juegos/comunidad/agente IA.
// Ejecutar: node tests/juegos-comunidad-ia-161.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

// Agente IA: agenda de baloncesto sin modelo, noticias con modelo
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("const basketStrongData"), "datos fuertes baloncesto");
assert.ok(fn.includes("const basketNewsIntent"), "noticias baloncesto al modelo");
assert.ok(fn.includes("esta noche|esta tarde|finde|fin de semana"), "hoy/finde es intencion de datos");
assert.ok(fn.includes("sabado|domingo|proximo|proximos"), "dia citado/proximo es intencion de datos");
assert.ok(fn.includes("const basketHistory"), "seguimiento de baloncesto por historial");
assert.ok(fn.includes("no te invento ningún resultado"), "respuesta determinista honesta");
// Las regex reales del servidor, extraidas y probadas tal cual
const grab = (name) => {
  const m = fn.match(new RegExp("const " + name + " =\\s*\\n?\\s*(/[^\\n]+/)"));
  assert.ok(m, name + " extraible");
  return eval(m[1]);
};
const strong = grab("basketStrongData"), news = grab("basketNewsIntent");
const padded = (q) => " " + q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ") + " ";
assert.ok(strong.test(padded("marcador de la NBA")), "marcador fuerte");
assert.ok(news.test(padded("noticias de la NBA hoy")), "noticias hoy no es agenda");
assert.ok(!strong.test(padded("noticias de la NBA hoy")), "noticias hoy sin dato fuerte");

// Fantasy: copia honesta, bonus capitan ya activo en servidor (1.5x)
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("suma un 50% adicional sobre sus puntos del once titular"), "capitan +50%");
assert.ok(!fantasy.includes("El bonus de puntos se activará"), "sin bonus futuro caducado");
assert.ok(!fantasy.includes("aparecerán cuando conectemos una fuente"), "sin aviso caducado inicial");
assert.ok(fantasy.includes("plantilla de 18 jugadores (11 titulares + 7 suplentes)"), "plantilla 18");

// Porra: cierre en vivo sin recargar
const porra = read("porra.html");
assert.ok(porra.includes("new Date(p.kickoff)>new Date()"), "proximo cierre futuro");
assert.ok(porra.includes("saveAllBtn.hidden=!(user&&openCards)"), "guardar todos se oculta al cierre");
assert.ok(porra.includes("setInterval(paintCountdowns,10000)"), "cuenta atras cada 10 s");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 45, "SW v45 o posterior");
console.log("juegos-comunidad-ia-161 OK");
