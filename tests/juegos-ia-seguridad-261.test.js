// Juegos/IA/seguridad tras PR #259: torneo en lobby que caduca,
// perfil Basket para quien solo juega duelos, mercado Fantasy del
// dia y topes de tamano en lo escribible por el cliente.
// Ejecutar: node tests/juegos-ia-seguridad-261.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const mig = read("supabase/migrations/20261220120000_juegos_ia_seguridad_261.sql");

// 1. Lobby de torneo: caduca a los 7 dias, no bloquea el hueco.
assert.ok(mig.includes("where creator_id = v_uid and status = 'lobby'"),
  "crear torneo cancela antes los lobbys caducados del creador");
assert.ok(mig.includes("La invitación ha caducado"),
  "responder a un lobby de mas de 7 dias da error claro");

// 2. Perfil Basket: backfill + trigger, para que el claim ELO no
//    falle a quien nunca jugo una partida normal.
assert.ok(mig.includes("insert into public.basketball_profiles (user_id)\nselect p.id from public.profiles p"),
  "backfill de basketball_profiles desde profiles");
assert.ok(mig.includes("create trigger profiles_basketball_profile"),
  "trigger crea el perfil Basket al crear el perfil");

// 3. Mercado: ensure (caduca ayer, repone hoy) antes de elegir la
//    oferta, no despues de comprar.
const ensureAt = mig.indexOf("perform public.fantasy_ensure_market_offers(t.competition_slug);");
const listingAt = mig.indexOf("select * into l from public.market_listings");
assert.ok(ensureAt > -1 && listingAt > -1 && ensureAt < listingAt,
  "buy_market_player refresca el mercado antes de comprar");
assert.strictEqual(mig.split("fantasy_ensure_market_offers(t.competition_slug)").length - 1, 1,
  "ensure se llama una sola vez en la compra");

// 4. Topes de tamano en jsonb/texto del cliente.
for (const regla of [
  "pg_column_size(settings) <= 32768",
  "pg_column_size(match_state) <= 32768",
  "pg_column_size(lineup_assignments) <= 4096",
  "char_length(player_name) <= 120",
  "char_length(logo_url) <= 2048",
]) {
  assert.ok(mig.includes(regla), "tope presente: " + regla);
}
assert.ok(mig.includes("_size_cap"), "constraints con nombre *_size_cap (rollback facil)");

// 5. Clave de puesto Fantasy sin desbordar el cast a integer.
assert.ok(mig.includes("'^(POR|DEF|MED|DEL)-[0-9]{1,2}$'"),
  "puesto de alineacion con 1-2 digitos");

// Las funciones recreadas quedan solo para authenticated.
for (const fn of [
  "basketball_create_friend_tournament(text, text[])",
  "basketball_reply_friend_tournament(uuid, boolean)",
  "buy_market_player(uuid, uuid)",
]) {
  assert.ok(mig.includes("revoke all on function public." + fn), "revoke " + fn);
  assert.ok(mig.includes("grant execute on function public." + fn), "grant " + fn);
}

console.log("juegos-ia-seguridad-261 OK");
