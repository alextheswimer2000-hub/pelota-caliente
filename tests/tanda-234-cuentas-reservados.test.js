// Tanda tras PR #233: registro Fantasy/Basket con paridad de portada
// (confirmacion con redirect, reenvio, recuperacion, errores en
// espanol), usernames reservados anti-suplantacion y borrador de la
// porra borrado al cerrar sesion.
// Ejecutar: node tests/tanda-234-cuentas-reservados.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => { const base = fs.readFileSync(path.join(root, n), "utf8"); const extra = ({"porra.html":["porra.css","porra.js"],"juegos.html":["juegos.css","juegos.js"],"estadisticas-jugadores.html":["estadisticas-jugadores.css","estadisticas-jugadores.js"],"modo-carrera.html":["modo-carrera.css","modo-carrera-hub.css","carrera-musica-entrenamiento.js","modo-carrera.js"]})[n]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") : base; }; /* v92: HTML+CSS+JS */

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
// El correo de confirmacion vuelve a Fantasy, no al Site URL generico.
assert.ok(fantasy.includes('emailRedirectTo:FANTASY_AUTH_REDIRECT'),
  "signUp Fantasy con emailRedirectTo");
assert.ok(fantasy.includes("FANTASY_AUTH_REDIRECT=location.origin+location.pathname"),
  "redirect de confirmacion a fantasy.html");
assert.ok(fantasy.includes('id="resendConfirmation"'), "boton de reenvio en Fantasy");
assert.ok(fantasy.includes("db.auth.resend({type:\"signup\""),
  "reenvio de confirmacion en Fantasy");
assert.ok(fantasy.includes('id="resetPassword"'), "recuperacion de contrasena en Fantasy");
assert.ok(fantasy.includes("db.auth.resetPasswordForEmail(email,{redirectTo:FANTASY_AUTH_REDIRECT})"),
  "reset con redirect a Fantasy");
assert.ok(fantasy.includes("Tu correo aún no está confirmado"),
  "error de correo sin confirmar explicado en espanol");
assert.ok(fantasy.includes("isReservedUsername(username)"),
  "registro Fantasy rechaza usernames reservados");
assert.ok(fantasy.includes('kind==="signup"?8:6'),
  "contrasena de registro minimo 8, acceso sigue aceptando 6");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(basket.includes('id="resendConfirmation"'), "reenvio de confirmacion en Basket");
assert.ok(basket.includes('id="resetPassword"'), "recuperacion de contrasena en Basket");
assert.ok(basket.includes("BASKET_AUTH_REDIRECT=location.origin+location.pathname"),
  "redirects de correo a basket-arena.html");
assert.ok(basket.includes("Tu correo aún no está confirmado"),
  "Basket ya no explica el correo sin confirmar como clave invalida");
assert.ok(!basket.includes("ENTRAR / CREAR CUENTA"),
  "el boton de Basket ya no promete crear cuenta si solo entra");

const cuenta = read("cuenta.js");
assert.ok(cuenta.includes("RESERVED_USERNAMES"), "lista de reservados en cuenta.js");
assert.ok(cuenta.includes("!isReservedUsername(name)"),
  "validateUsername rechaza reservados");
assert.ok(cuenta.includes("está reservado para Pelota Caliente"),
  "mensaje de reservado al guardar perfil");

const porra = read("porra.html");
assert.ok(porra.includes('event==="SIGNED_OUT"){try{localStorage.removeItem(PORRA_DRAFT_KEY)}'),
  "borrador de la porra borrado al cerrar sesion");

const mig = read("supabase/migrations/20261220070000_usernames_reservados.sql");
assert.ok(mig.includes("profiles_username_not_reserved"),
  "constraint anti-reservados en profiles");
assert.ok(mig.includes("regexp_replace(username, '[._-]', '', 'g')"),
  "comparacion normalizada sin punto/guion/guion bajo");
assert.ok(mig.includes("'pelotacaliente'") && mig.includes("'admin'") && mig.includes("'soporte'"),
  "marca y administracion reservadas");
assert.ok(mig.includes("Ese nombre de usuario está reservado"),
  "claim_username rechaza reservados con mensaje claro");
assert.ok(mig.includes("base_name := 'manager_pc'"),
  "alta con nombre reservado cae a manager_pc, no a manager");
assert.ok(mig.includes("grant execute on function public.claim_username(text, text) to authenticated"),
  "claim_username sigue solo para autenticados");
assert.ok(mig.includes("revoke all on function public.handle_new_fantasy_user()"),
  "trigger de alta sin ejecucion publica");

const sw = read("sw.js");
assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 82, "SW v82 o posterior para recoger el frontend nuevo");

console.log("tanda-234-cuentas-reservados: ok");
