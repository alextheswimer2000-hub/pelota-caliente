// Tanda tras PR #204: juegos/IA/comunidad.
// Ejecutar: node tests/tanda-205-juegos-ia.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

// Agente IA: sin inventar cuotas/apuestas, stats individuales,
// arbitro generico, canal ni tiempo del partido. Porra/Fantasy
// siguen fuera por gameIntent.
const fn = read("supabase/functions/agente-ia/index.ts");
assert.ok(fn.includes("cuotas?|apostar|apuestas?"), "agente cuotas/apuestas sin inventar");
assert.ok(fn.includes("cuantos goles (lleva|tiene|ha marcado|marco)"), "agente goles de un jugador sin inventar");
assert.ok(fn.includes("tarjetas amarillas|tarjetas rojas"), "agente tarjetas sin inventar");
assert.ok(fn.includes("quien es el arbitro|arbitro del"), "agente arbitro generico sin inventar");
assert.ok(fn.includes("a que canal"), "agente canal variante sin inventar");
assert.ok(fn.includes("que tiempo hara"), "agente tiempo sin inventar");
assert.ok(fn.includes("cuotas de apuestas, prevision del tiempo"), "agente respuesta nombra cuotas/tiempo");

// Chat: tu mensaje se pinta al insertar, sin esperar al realtime
// (con el canal caido no se veia aunque estuviera guardado).
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes('.select("id,display_name,message,created_at").single()'), "chat insert devuelve la fila entera");
assert.ok(index.includes("ownIds.add(String(inserted.id));add({...inserted,avatar_choice:"), "chat pinta el mensaje propio al enviar");

// Fantasy: guardado pendiente persistido; al recargar no se pisa la
// copia local con la del servidor y se reintenta el guardado.
const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(fantasy.includes("function markTeamSettingsPending(v)"), "fantasy pendiente persistido");
assert.ok(fantasy.includes('localStorage.setItem(teamSettingsPendingKey(),"1")'), "fantasy marca pendiente en disco");
assert.ok(fantasy.includes("if(pendingLocal){teamSettingsPendingSave=true;teamSettingsNeedsSave=true;"), "fantasy no pisa copia local pendiente");
// Desde la tanda 215 el pendiente lo limpia solo el ultimo guardado
// de la serie (uno viejo aterrizando tarde no debe borrar el aviso de
// un cambio mas nuevo aun en vuelo).
assert.ok(fantasy.includes("teamSettingsSaveSeqByKey.get(pendingKey)===seq"), "fantasy limpia pendiente al guardar el ultimo");

// Basket: campeones y pista no rompen sin localStorage (privado/cuota).
const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes('try{localStorage.setItem("basketArenaChampions"'), "basket campeones con red");
assert.ok(basket.includes("try{localStorage.setItem('basketArenaCourt',courtStyle)}catch(e){}"), "basket pista con red");

// SW v65 o posterior para que la PWA recoja la tanda.
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 65, "SW v65+");

console.log("tanda-205-juegos-ia: OK");
