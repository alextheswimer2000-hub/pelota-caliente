const fs = require("fs"), assert = require("assert");
const read = (f) => fs.readFileSync(f, "utf8");
const quiz = read("quiz.html"), js = read("quiz.js"), index = read("index.html"), juegos = read("juegos.html"), sw = read("sw.js");
// Fantasy sigue visible (corrección 2026-12-28: no ocultar, pulirlo será lo último)
assert.ok(index.includes('href="./fantasy.html"'), "Fantasy visible en portada");
assert.ok(juegos.includes('href="./fantasy.html"'), "Fantasy visible en juegos");
// Quiz enlazado y jugable
for (const [n, s] of [["index", index], ["juegos", juegos]]) assert.ok(s.includes('href="./quiz.html"'), "quiz enlazado en " + n);
assert.ok(quiz.includes('id="empezar"') && quiz.includes('id="opciones"') && quiz.includes("data-pc-identity"), "quiz con inicio, opciones e identidad compartida");
assert.ok(!quiz.includes("@") || !/correo|email/i.test(quiz.split("cuenta.js")[0].split("<main")[1] || ""), "quiz no muestra correo");
const n = (js.match(/\{ q:/g) || []).length;
assert.ok(n >= 15, "banco de preguntas >=15: " + n);
assert.ok(js.includes("slice(0, 10)") && js.includes("queda = 20") && js.includes("pc-quiz-record"), "10 preguntas, 20s, récord");
assert.ok(sw.includes("pelota-caliente-v161") && sw.includes("./quiz.html"), "SW v161 protege quiz");
assert.ok(read("sitemap.xml").includes("quiz.html"), "quiz en sitemap");
console.log("quiz-tras358 OK", n, "preguntas");
