// Identidad compartida entre portada, Fantasy, Basket Arena y Modo Carrera.
// Uso: node tests/identidad-compartida.test.js
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const cuenta = read("cuenta.js");

// Todas las superficies cargan la misma fuente de identidad.
for (const page of ["index.html", "fantasy.html", "basket-arena.html", "modo-carrera.html"]) {
  const html = read(page);
  if (!html.includes('./cuenta.js')) throw new Error(page + ": falta cuenta.js compartido");
  if (page === "index.html" && !html.includes('id="account-open"')) throw new Error("Portada: falta el acceso al perfil");
}

// El perfil público se obtiene de profiles, puntos del monedero común,
// y los datos se publican mediante un único evento entre módulos.
for (const needle of [
  '.from("profiles")',
  '.select("username,avatar_choice,favorite_team_ids,favorite_team_id")',
  '.from("user_point_wallets")',
  '.select("points")',
  'window.dispatchEvent(new CustomEvent("pelota:identidad"',
  'window.addEventListener("pelota:refresh-points"',
  'async setProfile(username, avatar)',
  'client.rpc("claim_username"',
  'avatar_choice: chosenAvatar',
]) if (!cuenta.includes(needle)) throw new Error("cuenta.js: falta " + needle);

// No se permite derivar el nombre visible del email ni conservar puntos
// de la sesión anterior al cambiar de usuario.
if (cuenta.includes("user.email")) throw new Error("El correo no puede ser identidad pública");
if (!cuenta.includes('identity?.id === user.id ? identity.points : 0'))
  throw new Error("Los puntos no deben heredarse de otra sesión");

// Los favoritos pertenecen a la cuenta autenticada: no se importan
// automáticamente valores de localStorage al iniciar otra sesión.
const equipos = read("equipos.html");
if (!equipos.includes('favoriteIds=Array.isArray(profile?.favorite_team_ids)?profile.favorite_team_ids:(profile?.favorite_team_id?[profile.favorite_team_id]:[])'))
  throw new Error("equipos.html: la cuenta debe ser la fuente principal de favoritos");
if (!equipos.includes("Nunca importar automáticamente favoritos locales a otra sesión"))
  throw new Error("equipos.html: falta protección contra mezcla de cuentas");
if (!equipos.includes('db.from("profiles").update({favorite_team_ids:next,favorite_team_id:next[0]||null}).eq("id",user.id)'))
  throw new Error("equipos.html: falta guardar cambios de favoritos en la cuenta");


// Una cuenta autenticada nunca rescata favoritos del dispositivo: el perfil
// vacío debe limpiar la selección, no heredar datos de una sesión anterior.
const portada = read("portada.js");
const identityLoader = cuenta.slice(cuenta.indexOf("async function loadIdentity"), cuenta.indexOf("function paintIdentity"));
if (identityLoader.includes("pelota-caliente-favorite-teams") || identityLoader.includes("pelota-caliente-favorite-team"))
  throw new Error("cuenta.js: no debe usar favoritos locales para una cuenta autenticada");
if (!portada.includes("authenticated=true") || !portada.includes("if(!authenticated)"))
  throw new Error("portada.js: debe distinguir sesión autenticada de visitante");
if (!portada.includes("localStorage.removeItem(FAVORITE_TEAM_KEY)"))
  throw new Error("portada.js: debe limpiar el favorito antiguo cuando el perfil está vacío");
if (!portada.includes("if(profileError)throw profileError"))
  throw new Error("portada.js: no debe ocultar errores de lectura del perfil");


// Las monedas del juego notifican al chip compartido y el refresco se agrupa.
const basketArena = read("basket-arena.js");
if (!basketArena.includes("window.dispatchEvent(new CustomEvent('pelota:refresh-points'))"))
  throw new Error("Basket Arena: al actualizar el saldo debe refrescar el perfil compartido");
if (!cuenta.includes("clearTimeout(identityRefreshTimer)") || !cuenta.includes("identityRefreshTimer = setTimeout"))
  throw new Error("cuenta.js: los refrescos del perfil deben agruparse para evitar consultas repetidas");
if (!basketArena.includes("let profileLoadToken=0") || !basketArena.includes("if(token!==profileLoadToken||(user?.id||null)!==requestedUser)return"))
  throw new Error("Basket Arena: una carga antigua no debe sobrescribir el progreso de otra cuenta");
if (!basketArena.includes("profile=null;selectedBall='classic';renderWallet()"))
  throw new Error("Basket Arena: al cerrar sesión debe limpiar el saldo y balón de la cuenta anterior");


console.log("identidad-compartida: OK");
