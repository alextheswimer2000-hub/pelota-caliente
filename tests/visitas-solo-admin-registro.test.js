/* Contador privado: la migracion de re-asegurado de grants deja
   visitas_hoy sin anon, administradores inaccesible desde la web y
   registrar_visita abierto solo para contar (sin cifra a no-admin,
   eso lo filtra visitas_hoy en 20261220040000).
   Ejecutar: node tests/visitas-solo-admin-registro.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");

const sql = read(
  "supabase/migrations/20261220060000_visitas_solo_admin_grants_reasegurados.sql");
assert(sql.includes(
  "revoke all on table public.administradores from public, anon, authenticated"),
  "administradores sin grants web");
assert(sql.includes(
  "revoke all on table public.visitas_diarias from public, anon, authenticated"),
  "visitas_diarias sin grants web");
assert(sql.includes(
  "revoke all on function public.es_administrador() from public, anon, authenticated"),
  "es_administrador solo para RPC security definer");
assert(sql.includes(
  "revoke all on function public.visitas_hoy() from public, anon"),
  "visitas_hoy sin anon: REST anonimo responde 401");
assert(sql.includes(
  "grant execute on function public.visitas_hoy() to authenticated"),
  "visitas_hoy solo con sesion (y la cifra solo si es admin)");
assert(!/grant execute on function public\.visitas_hoy\(\) to anon/.test(sql),
  "nunca visitas_hoy para anon");
assert(sql.includes(
  "grant execute on function public.registrar_visita(text) to anon, authenticated"),
  "contar sigue abierto a todo el mundo");
assert(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(sql), "sin correos en la migracion");
assert(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(sql),
  "sin user_id en la migracion");

console.log("visitas-solo-admin-registro: OK");
