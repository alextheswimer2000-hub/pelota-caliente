// Frente A: rendimiento, móvil, perfiles y registro.
// - Identidad (username/avatar/puntos) en paralelo, escudos después.
// - Errores de Auth en español claro + reenvío si falta confirmar correo.
// - Buscador global sin acentos («atletico» -> Atlético, «espana» -> España).
// - Portada no repinta noticias si la firma no cambia.
// - Móvil: titulares/tarjetas sin desborde, diálogo de cuenta 100dvh.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");
const index = (read("index.html")+read("portada.css")+read("portada.js")+read("portada-inicio.css")+read("portada-extra.css")+read("portada-arranque.js"));
const cuenta = read("cuenta.js");
const sw = read("sw.js");

// Identidad en paralelo: una sola Promise.all con las 3 consultas base.
assert(cuenta.includes("const [profile, wallet, basket] = await Promise.all(["),
  "perfil/puntos/monedas en paralelo");
assert(!/await client\s*\n?\s*\.from\("user_point_wallets"\)/.test(cuenta),
  "sin espera en serie para puntos");
assert(cuenta.indexOf("paintIdentity();\n    if (favoriteIds.length)")
  > cuenta.indexOf("Pintar ya username/avatar/puntos"),
  "pinta identidad antes de pedir escudos");
// Nunca correo como nombre público.
assert(!cuenta.includes("user.email"), "cuenta.js no usa el correo como identidad");

// Mensajes de cuenta en español, sin texto crudo de Supabase.
for (const needle of [
  "function accountErrorText(error)",
  "Correo o contraseña incorrectos",
  "Tu correo aún no está confirmado",
  "Ese correo ya tiene una cuenta",
  "accountNotice(accountErrorText(error),\"error\")",
]) assert(index.includes(needle), "mensaje claro: " + needle);
assert(!index.includes('accountNotice(msg.includes("rate limit")'),
  "fuera el mensaje crudo en inglés");
// Login sin confirmar ofrece reenviar el correo.
assert(index.includes('pendingConfirmationEmail=email;document.getElementById("account-resend").hidden=false}accountNotice(accountErrorText'),
  "reenvío visible tras email-not-confirmed");

// Buscador sin acentos con comodín + filtro normalizado.
assert(index.includes('replace(/[aeiou]/g,"_")'), "comodín de vocales");
assert(index.includes("looseN"), "comodín de ñ");
assert(index.includes("hits(t.name)||hits(t.short_name)"), "filtro normalizado equipos");
assert(index.includes("hits(p.name)"), "filtro normalizado jugadores");

// Portada sin repintado innecesario.
assert(index.includes("lastNewsSignature"), "firma de noticias");
assert(index.includes("if(signature===lastNewsSignature"), "salta repintado si no cambia");

// Móvil sin cortes.
assert(index.includes("overflow-wrap:break-word"), "titulares sin desborde");
assert(index.includes("calc(100dvh - 36px)"), "diálogo de cuenta con dvh");

// SW versionado para que la PWA recoja la tanda.
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=74, "SW v74+");
console.log("frente-a ok");
