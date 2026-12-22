// El calendario debe diferir su script principal para no bloquear el parser.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "calendario.html"), "utf8");
const js = fs.readFileSync(path.join(root, "calendario.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert.match(html, /<script defer src="\.\/calendario\.js"><\/script>/, "El calendario carga su script con defer");
assert.doesNotMatch(html, /supabase-js@2\.49\.4|supabase-guard\.js/, "El calendario no descarga Supabase en la carga inicial");
assert.match(js, /function getCalendarAccount\(\)[\s\S]*?tag\.async=true[\s\S]*?account=await getCalendarAccount\(\)/, "Supabase se solicita bajo demanda al abrir los favoritos");
assert.ok(js.includes("DOMContentLoaded"), "El calendario inicializa tras parsear el HTML");
const cacheVersion = Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]);
assert.ok(cacheVersion >= 123, "La PWA renueva caché");
console.log("calendar-deferred-script.test.js OK");
