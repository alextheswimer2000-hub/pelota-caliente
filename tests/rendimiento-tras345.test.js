// Rendimiento tras #345 (2026-12-27): noticias.json pesaba
// 155 KB (39 KB gzip) y la cache de enlaces Google era 61 KB
// sin uso en frontend. Topes 500->200 e historial 50->25:
// ~110 KB (28 KB gzip). SW v154.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const py = fs.readFileSync("actualizar_noticias.py", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");

test("cache Google e historial con tope reducido", () => {
  assert.match(py, /ENLACES_RESUELTOS_GOOGLE\.items\(\)\)\[-200:\]/);
  assert.match(py, /INTENTOS_RESOLUCION_GOOGLE\.items\(\)\)\[-200:\]/);
  assert.match(py, /alertas_anteriores\)\[:25\]/);
  assert.ok(!/\[-500:\]/.test(py), "sin tope 500");
});

test("SW v154 o posterior", () => {
  assert.match(sw, /v154:/);
  assert.ok(
    Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 154,
    "SW v154 o posterior");
});
