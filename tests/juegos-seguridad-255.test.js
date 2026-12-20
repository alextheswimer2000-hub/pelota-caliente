// Juegos/IA/seguridad tras PR #254: la Liga Global Fantasy no se puede
// secuestrar creando una liga publica con nombre propio.
// Ejecutar: node tests/juegos-seguridad-255.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const mig = read("supabase/migrations/20261220110000_fantasy_liga_publica_solo_global.sql");

// Servidor: toda liga creada por un usuario nace privada, pida lo que pida.
assert.ok(mig.includes("values (t.competition_slug, v_name, auth.uid(), false)"),
  "create_fantasy_league fuerza is_public=false");
assert.ok(!mig.includes("coalesce(p_is_public"),
  "p_is_public del cliente ya no decide");
assert.ok(mig.includes("'is_public', false"), "la respuesta declara liga privada");

// Nombre de la Liga Global reservado y tope de ligas sin carrera.
assert.ok(mig.includes("liga global pelota caliente%"),
  "nombre Liga Global reservado");
assert.ok(mig.includes("fantasy_create_league:"),
  "candado por usuario al crear ligas");
assert.ok(mig.includes(">= 10"), "tope de 10 ligas por competicion intacto");

// Grants: solo authenticated ejecuta, anon/public fuera.
assert.ok(mig.includes("revoke all on function public.create_fantasy_league(uuid, text, boolean)"),
  "revoke de la RPC");
assert.ok(mig.includes("grant execute on function public.create_fantasy_league(uuid, text, boolean)"),
  "grant solo a authenticated");

// Cliente: sigue pidiendo privada y la global va por su RPC propia.
const fantasy = read("fantasy.js");
assert.ok(fantasy.includes('rpc("create_fantasy_league"') && fantasy.includes("p_is_public:false"),
  "cliente crea ligas privadas");
assert.ok(fantasy.includes('rpc("join_public_fantasy_league"'),
  "la Liga Global se une por join_public_fantasy_league");

console.log("juegos-seguridad-255 OK");
