const fs = require("fs"), assert = require("assert");
const read = (f) => fs.readFileSync(f, "utf8");
const quiz = read("quiz.html"), js = read("quiz.js"), css = read("quiz.css"), sw = read("sw.js");
// Dos modos visibles
for (const id of ["empezar", "empezarEscudos", "escudos", "hudNivel", "cambiarModo"])
  assert.ok(quiz.includes('id="' + id + '"'), "quiz con #" + id);
assert.ok(quiz.includes("MODO ESCUDOS"), "modo escudos anunciado");
// Dificultad progresiva real
for (const s of ["Fácil", "Media", "Difícil", "Experto", "nivel++", "fallosSeguidos >= 2", "BASE[p.n]", "TIEMPO[actual.n]"])
  assert.ok(js.includes(s), "progresivo: " + s);
// Banco ampliado por niveles en ambos modos
for (const n of [1, 2, 3, 4]) {
  assert.ok((js.match(new RegExp("n:" + n + ",q:", "g")) || []).length >= 6, "preguntas nivel " + n);
  assert.ok((js.match(new RegExp("n:" + n + ",j:", "g")) || []).length >= 5, "jugadores nivel " + n);
}
// Escudos con fallback a iniciales, nunca imagen rota
assert.ok(js.includes("crests.football-data.org/") && js.includes("img.onerror") && js.includes("iniciales(club.nombre)"), "escudos + fallback");
assert.ok(css.includes(".escudos") && css.includes(".ini"), "css escudos");
// SW nuevo protege quiz
assert.ok(sw.includes("pelota-caliente-v163") && sw.includes("./quiz.html"), "SW v163");
console.log("quiz-progresivo-escudos OK");
