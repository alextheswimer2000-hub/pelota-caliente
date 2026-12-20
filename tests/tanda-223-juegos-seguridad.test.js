// Tanda tras PR #221: Fantasy/Basket grants por columna.
// Ejecutar: node tests/tanda-223-juegos-seguridad.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

const mig = read("supabase/migrations/20261220050000_fantasy_grants_columnas.sql");
// Presupuesto y puntos ya no se pueden tocar desde el cliente.
assert.ok(mig.includes("revoke insert, update on table public.fantasy_teams from authenticated"),
  "fantasy_teams sin escritura de tabla entera");
assert.ok(mig.includes("grant update (team_name) on table public.fantasy_teams"),
  "solo se puede renombrar el equipo");
assert.ok(!/grant update \([^)]*(budget|total_points)/.test(mig),
  "budget/total_points fuera del grant de update");
assert.ok(mig.includes("revoke insert, update on table public.fantasy_team_settings from authenticated"),
  "ajustes sin escritura de tabla entera");
assert.ok(!/grant (insert|update) \([^)]*updated_at/.test(mig),
  "updated_at no lo escribe el cliente");
assert.ok(mig.includes("fantasy_team_settings_touch_updated_at"),
  "updated_at lo sella el servidor");
assert.ok(mig.includes("revoke select (user_id) on table public.basketball_leaderboard"),
  "records Basket sin user_id legible");

const mig2 = read("supabase/migrations/20261220050001_basket_leaderboard_sin_user_id.sql");
assert.ok(mig2.includes("revoke select on table public.basketball_leaderboard from authenticated"),
  "vista de records sin SELECT de tabla entera");
assert.ok(!/grant select \([^)]*user_id/.test(mig2), "user_id fuera del grant de la vista");

const basket = (read("basket-arena.html")+read("basket-arena.css")+read("basket-arena.js"));
assert.ok(!/basketball_leaderboard[^;]*eq\('user_id'/.test(basket),
  "records propios sin filtrar por user_id (RLS de la vista)");
assert.ok(basket.includes("from('basketball_leaderboard').select('mode_seconds,difficulty,score,shots,made,created_at')"),
  "records siguen cargando las columnas visibles");

const fantasy = (read("fantasy.html")+read("fantasy.css")+read("fantasy.js"));
assert.ok(!fantasy.includes("updated_at:new Date().toISOString()"),
  "Fantasy ya no envia updated_at");
assert.ok(fantasy.includes('db.from("fantasy_teams").update({team_name:name})'),
  "renombrar equipo sigue siendo la unica escritura sobre fantasy_teams");

assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 75, "SW v75+");

console.log("tanda-223 juegos/seguridad OK");
