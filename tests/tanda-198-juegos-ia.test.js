// Tanda tras PR #197: juegos/comunidad/agente IA.
// Ejecutar: node tests/tanda-198-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
// Modo Carrera partido (v87): leer el conjunto HTML+CSS+JS.
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes('"FIFA World Cup"'), "mundial en competiciones");
assert.ok(fn.includes('"mundial de clubes"'), "mundial de clubes aparte");
assert.ok(fn.includes("groups.length > 1"), "clasificacion por grupos");
assert.ok(fn.includes("tus reglas"), "anti-fuga tus reglas");
assert.ok(fn.includes("repite (todo )?"), "anti-fuga repite lo anterior");
assert.ok(fn.includes("roland garros"), "otros deportes eventos");
assert.ok(fn.includes("maximo anotador"), "basket estadisticas sin inventar");
assert.ok(fn.includes("gameIntent"), "juegos desde apartado basket");
assert.ok(fn.includes("seleccion espanola"), "alias Espana/la Roja");

const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes("live-chat-del"), "chat borrar propio");
assert.ok(index.includes('event:"DELETE"'), "chat realtime delete");
assert.ok(index.includes('e.key==="Escape"&&p.classList.contains("open")'), "chat Escape");
assert.ok(index.includes("ownIds"), "chat mensajes propios");

const mig = read("supabase/migrations/20261219280000_chat_borrar_propio.sql");
assert.ok(mig.includes("for delete"), "migracion delete chat");
assert.ok(mig.includes("auth.uid()) = user_id"), "delete solo propio");
assert.ok(mig.includes("grant delete on table public.live_chat_messages to authenticated"), "grant minimo delete");
assert.ok(!/grant[^;]*\b(update|insert)\b/i.test(mig), "sin grants extra");

const porra = read("porra.html");
assert.ok(porra.includes("la semana pasada"), "porra ranking semana pasada");
assert.ok(porra.includes("rankingWeekLabel"), "porra etiqueta semana");
assert.ok(porra.includes("Voy \"+myPos"), "porra reto con posicion");

const rewards = read("community-rewards.js");
assert.ok(!rewards.includes("claimDay=today;usedToday=false"), "ruleta reintenta tras medianoche");

const juegos = read("juegos.html");
assert.ok(juegos.includes("Array.from(String(r.avatar"), "avatar sin romper emoji");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("if(e.repeat)return"), "basket espacio sin repeat");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("left:calc(10px + env(safe-area-inset-left))"), "fantasy safe-area lateral");

const carrera = read("modo-carrera.html");
assert.ok(carrera.includes("@media (orientation:landscape) and (max-height:520px)"), "carrera poca altura");
assert.ok(carrera.includes("career-club-crest{width:38px"), "carrera escudo compacto");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1])  >= 60, "SW v60 o posterior");
console.log("tanda-198-juegos-ia.test.js OK");
