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
console.log("identidad-compartida: OK");
