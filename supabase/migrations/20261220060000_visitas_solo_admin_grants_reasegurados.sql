-- Contador de visitas privado: re-asegurar grants (sin cambio de
-- comportamiento) y dejar traza del registro reparado.
--
-- Auditoria 2026-12-20 (frente A tras PR #227): la migracion
-- 20261220040000_visitas_solo_admin estaba APLICADA en produccion
-- (tabla administradores con RLS y sin politicas, es_administrador,
-- visitas_hoy solo para authenticated devolviendo {privado:true} a
-- cuentas normales, registrar_visita sin cifra para no-admin, una
-- cuenta administradora activada) pero NO estaba registrada en
-- supabase_migrations.schema_migrations: la secuencia saltaba de
-- 20261220030000 a 20261220050000. El registro se reparo insertando
-- la fila 20261220040000/visitas_solo_admin, y esta migracion
-- re-asegura los grants exactos de forma idempotente para que
-- cualquier deriva futura quede corregida al aplicarla.
--
-- Verificado en vivo con REST anonimo (clave publicable):
-- visitas_hoy -> 401, administradores/visitas_diarias/profiles ->
-- 401, registrar_visita con token no valido -> {privado:true} sin
-- cifra. La cifra solo sale con sesion administradora.
--
-- Idempotente. Rollback: ninguno necesario (mismos grants que
-- 20261220040000); revertir seria volver a conceder visitas_hoy a
-- anon, lo que reabriria la cifra al publico.

revoke all on table public.administradores from public, anon, authenticated;
revoke all on table public.visitas_diarias from public, anon, authenticated;

revoke all on function public.es_administrador() from public, anon, authenticated;

revoke all on function public.visitas_hoy() from public, anon;
grant execute on function public.visitas_hoy() to authenticated;

revoke all on function public.registrar_visita(text) from public;
grant execute on function public.registrar_visita(text) to anon, authenticated;
