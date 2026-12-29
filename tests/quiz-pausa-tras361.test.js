const fs=require("fs"),assert=require("assert");
const q=fs.readFileSync("quiz.js","utf8"),sw=fs.readFileSync("sw.js","utf8");
assert(q.includes("if (document.hidden) return; queda--"),"timer pausa oculto");
assert(q.includes("if (document.hidden) { avanzar(); return; }"),"feedback pausa oculto");
assert(sw.includes("pelota-caliente-v164"));
console.log("quiz pausa ok");
