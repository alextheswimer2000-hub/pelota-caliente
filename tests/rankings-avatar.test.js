// Avatares públicos en los rankings de Basket Arena y Porra.
// Ejecutar: node tests/rankings-avatar.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const basket = read("basket-arena.js");
assert.ok(basket.includes("basketball_leaderboard_progress_with_avatar"),
  "Basket Arena consulta la RPC con avatar");
assert.ok(basket.includes("rank-avatar") && basket.includes("r.avatar||'⚽'"),
  "Basket Arena pinta el avatar recibido del servidor");
const basketCss = read("basket-arena.css");
assert.ok(basketCss.includes(".rank-avatar") && basketCss.includes(".rank-player"),
  "Basket Arena tiene estilos para avatar y nombre");

const porra = read("porra.js");
assert.ok(porra.includes('rpc("porra_ranking",{p_week_start:weekStart()})'),
  "Porra sigue consultando la clasificación calculada en servidor");
assert.ok(porra.includes("r.avatar||\"⚽\"") && porra.includes("rank-identity"),
  "Porra pinta el avatar del perfil");
assert.ok(!/textContent\s*=\s*[^;]*\.email/.test(porra),
  "Porra nunca muestra el correo");
const porraCss = read("porra.css");
assert.ok(porraCss.includes(".rank-identity") && porraCss.includes(".rank-avatar"),
  "Porra tiene estilos para la identidad del ranking");

const migration = read("supabase/migrations/20261221200000_perfiles_avatar_rankings.sql");
assert.ok(migration.includes("basketball_leaderboard_progress_with_avatar"),
  "La migración crea la RPC pública del ranking de Basket Arena");
assert.ok(migration.includes("create or replace function public.porra_ranking(p_week_start date)"),
  "La migración actualiza la firma activa del ranking semanal");
assert.ok(migration.includes("'avatar',case when pr.avatar_choice in"),
  "Las RPC solo devuelven avatares de la lista permitida");
assert.ok(migration.includes("revoke all on function public.porra_ranking(date) from public"),
  "La RPC mantiene permisos explícitos");
assert.ok(!migration.includes("'user_id'"),
  "Los rankings no exponen identificadores internos");
console.log("rankings-avatar.test.js OK");
