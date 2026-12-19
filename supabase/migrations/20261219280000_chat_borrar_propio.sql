-- Chat en directo: poder borrar tu propio mensaje.
-- Revisado en produccion 2026-12-19: live_chat_messages solo tenia
-- SELECT publico e INSERT con sesion (nombre fijado por trigger desde
-- profiles, freno de 5 s); un mensaje enviado por error quedaba para
-- siempre. Se concede DELETE solo sobre filas propias: la politica
-- ata auth.uid() = user_id y el permiso concedido es el minimo.
-- Rollback: drop policy "Users can delete own live chat" on
-- public.live_chat_messages; revoke delete on table
-- public.live_chat_messages from authenticated;
begin;

drop policy if exists "Users can delete own live chat"
  on public.live_chat_messages;
create policy "Users can delete own live chat"
  on public.live_chat_messages
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant delete on table public.live_chat_messages to authenticated;

commit;
