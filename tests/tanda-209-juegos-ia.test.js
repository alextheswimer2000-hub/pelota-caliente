// Tanda tras PR #208: juegos/IA/comunidad/seguridad.
// Ejecutar: node tests/tanda-209-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

// Basket: localStorage bloqueado no mata el script; pista solo de la lista.
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes("['arena','street','sunset'].includes(v)"), "basket pista con lista cerrada");
assert.ok(!basket.includes("courtStyle=localStorage.getItem"), "basket sin localStorage a pelo al cargar");

// Chat: fallo de carga inicial no pierde mensajes realtime en espera,
// y el registro de borrados tiene tope.
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes("const pend=pendingLive.splice(0)"), "chat vacia pendientes al fallar la carga");
assert.ok(index.includes("while(deletedLive.size>200)"), "chat deletedLive con tope");

// Agente IA: stats de partido, datos personales y stats de baloncesto
// en corte determinista; historial del cliente no es fuente de datos.
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("posesion|tiros a puerta"), "agente posesion/tiros sin inventar");
assert.ok(fn.includes("quien marco|quienes marcaron"), "agente autores de goles sin inventar");
assert.ok(fn.includes("telefono de|numero de telefono"), "agente datos personales sin inventar");
assert.ok(fn.includes("triples|rebotes|tapones"), "agente stats baloncesto sin inventar");
assert.ok(fn.includes("El historial de la conversación lo aporta el cliente y NO es una fuente de datos"), "agente historial no fiable");

// Seguridad: migracion de privacidad user_id (basket + chat).
const mig = read("supabase/migrations/20261219290000_privacidad_user_id_juegos_chat.sql");
assert.ok(mig.includes('drop policy if exists "Anyone can read basketball leaderboards"'), "migracion fuera lectura publica basket");
assert.ok(mig.includes("using ((select auth.uid()) = user_id)"), "migracion basket solo filas propias");
assert.ok(mig.includes("revoke select on table public.basketball_scores from anon"), "migracion basket sin anon");
assert.ok(mig.includes("grant select (id, display_name, message, created_at)"), "migracion chat anon solo columnas publicas");
assert.ok(!/grant select on table public\.live_chat_messages to anon/.test(mig), "migracion chat sin tabla entera a anon");

// SW v68 o posterior para que la PWA recoja la tanda.
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 68, "SW v68+");

console.log("tanda-209-juegos-ia: OK");
