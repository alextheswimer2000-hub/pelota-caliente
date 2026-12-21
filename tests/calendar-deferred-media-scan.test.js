// El calendario omite el escaneo inicial: no tiene medios estáticos y sus escudos dinámicos ya son lazy.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "calendario.html"), "utf8");
const nav = fs.readFileSync(path.join(root, "navegacion.js"), "utf8");
const js = fs.readFileSync(path.join(root, "calendario.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(html, /<body data-pc-skip-initial-media-scan>/, "El calendario omite el escaneo inicial que no necesita");
assert.doesNotMatch(html, /<img\b|<iframe\b/i, "El calendario no tiene imágenes ni iframes estáticos");
assert.match(html, /href="https:\/\/www\.football-data\.org\/"[^>]*aria-label=/, "Football-Data conserva una etiqueta accesible");
assert.match(html, /href="https:\/\/www\.bdfutbol\.com\/"[^>]*aria-label=/, "BDFutbol conserva una etiqueta accesible");
assert.match(nav, /hasAttribute\("data-pc-skip-initial-media-scan"\)[\s\S]*?else if \(document\.body\.hasAttribute\("data-pc-defer-initial-media-scan"\)\)/, "La página omite la pasada y otras páginas conservan el modo diferido");
assert.match(nav, /if \("MutationObserver" in window\) \{/, "El observador dinámico sigue activo");
assert.match(js, /img\.loading="lazy"/, "Los escudos dinámicos siguen cargando en diferido");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 134, "La PWA renueva caché");
console.log("calendar-deferred-media-scan.test.js OK");
