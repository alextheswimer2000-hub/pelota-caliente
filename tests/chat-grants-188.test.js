/* Chat en directo visible + grants minimos (auditoria 2026-12-19).
   Ejecutar: node tests/chat-grants-188.test.js */
const fs = require("fs");
const assert = require("assert");
const index = (fs.readFileSync("index.html", "utf8")+fs.readFileSync("portada.css", "utf8")+fs.readFileSync("portada.js", "utf8"));

/* El chat y el debate ya no estan ocultos con display:none !important. */
assert(!/#debate[^{]*\{display:none!important\}/.test(index), "debate visible");
assert(!/#live-chat-(launcher|panel)[^{]*\{display:none!important\}/.test(index),
  "chat visible");
assert(index.includes('id="live-chat-launcher"'), "lanzador del chat");
assert(index.includes('id="live-chat-panel"'), "panel del chat");
assert(index.includes("connectLiveChat"), "logica del chat");
assert(index.includes('from("live_chat_messages")'), "chat contra Supabase");

/* Movil: panel con 100dvh (teclado), lanzador sobre la barra inferior
   a la izquierda para no tapar el boton IA (derecha) ni la navegacion. */
assert(index.includes("calc(100dvh - 156px)"), "panel 100dvh en movil");
assert(!index.includes("calc(100vh - 100px)"), "sin 100vh en el chat");
assert(index.includes(".live-chat-launcher{left:16px;right:auto"), "lanzador izquierda");
assert(index.includes("bottom:calc(84px + env(safe-area-inset-bottom))"),
  "lanzador sobre la barra inferior");

/* Migracion de grants minimos: revoca todo y re-concede lo justo. */
const mig = fs.readFileSync(
  "supabase/migrations/20261219270000_grants_minimos_chat.sql", "utf8");
assert(mig.includes("revoke all privileges on table public.%I from public, anon, authenticated"));
assert(mig.includes("revoke all privileges on sequence public.%I"));
assert(mig.includes("public.live_chat_messages"), "chat en la matriz");
assert(/grant insert on table[\s\S]*live_chat_messages[\s\S]*to authenticated/.test(mig),
  "insert de chat solo authenticated");
assert(mig.includes("grant usage on sequence public.live_chat_messages_id_seq to authenticated"));
assert(mig.includes("revoke execute on function public.porra_ranking(jsonb, date)"));
assert(mig.includes("alter default privileges for role postgres in schema public"));
assert(!/^grant (insert|update|delete|truncate)[^;]*to anon/m.test(mig),
  "anon sin escritura");
assert(!/^grant[^;]*\btruncate\b/im.test(mig), "nadie recibe TRUNCATE");
assert(!/grant[^;]*\bporra_predictions\b/.test(mig), "porra_predictions sin grants");
assert(!/grant[^;]*\buser_point_wallets\b[^;]*to anon/.test(mig),
  "monedero no publico");

/* Service worker renovado para que la portada nueva llegue a la PWA. */
const sw = fs.readFileSync("sw.js", "utf8");
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 55, "SW v55 o posterior");

console.log("chat-grants-188 OK");
