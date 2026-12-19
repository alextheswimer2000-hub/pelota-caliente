-- Chat publico sin user_id tambien en realtime (2026-12-20).
-- Revisado en produccion antes de tocar nada:
-- - La PR #211 recorto PostgREST: anon solo lee columnas publicas de
--   live_chat_messages. Pero la tabla seguia en la publicacion
--   supabase_realtime, y Postgres Changes entrega la fila entera a quien
--   se suscribe con la clave anonima publica (la RLS de lectura es
--   qual=true para anon): el user_id de cada mensaje nuevo seguia
--   saliendo en el payload realtime aunque PostgREST ya no lo diera.
-- - Arreglo sin perder el directo: espejo publico live_chat_public con
--   solo id/display_name/message/created_at, sincronizado por trigger
--   (insert/update/delete, tambien el borrado en cascada al eliminar la
--   cuenta). El cliente carga y se suscribe al espejo; insertar, marcar
--   propios y borrar siguen en live_chat_messages con sesion.
-- - De paso, el freno anti-flood del chat (5 s) tenia carrera: dos
--   inserciones simultaneas leian el mismo ultimo mensaje y pasaban las
--   dos. Candado advisory por usuario dentro de la transaccion.
-- Rollback: volver a anadir live_chat_messages a supabase_realtime,
-- quitar live_chat_public de la publicacion y el cliente al original;
-- el espejo y su trigger pueden quedarse sin uso o borrarse.

begin;

create table if not exists public.live_chat_public (
  id bigint primary key,
  display_name text not null
    check (char_length(display_name) >= 1 and char_length(display_name) <= 32),
  message text not null
    check (char_length(message) >= 1 and char_length(message) <= 500),
  created_at timestamptz not null
);

alter table public.live_chat_public enable row level security;

drop policy if exists "Anyone can read public live chat"
  on public.live_chat_public;
create policy "Anyone can read public live chat"
  on public.live_chat_public
  for select
  to anon, authenticated
  using (true);

revoke all on table public.live_chat_public from public, anon, authenticated;
grant select on table public.live_chat_public to anon, authenticated;

insert into public.live_chat_public (id, display_name, message, created_at)
select id, display_name, message, created_at
from public.live_chat_messages
on conflict (id) do update
  set display_name = excluded.display_name,
      message = excluded.message,
      created_at = excluded.created_at;

create or replace function public.sync_live_chat_public()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    delete from public.live_chat_public where id = old.id;
    return old;
  end if;
  insert into public.live_chat_public (id, display_name, message, created_at)
  values (new.id, new.display_name, new.message, new.created_at)
  on conflict (id) do update
    set display_name = excluded.display_name,
        message = excluded.message,
        created_at = excluded.created_at;
  return new;
end;
$function$;

revoke all on function public.sync_live_chat_public()
  from public, anon, authenticated;

drop trigger if exists live_chat_public_sync on public.live_chat_messages;
create trigger live_chat_public_sync
  after insert or update or delete on public.live_chat_messages
  for each row execute function public.sync_live_chat_public();

-- Mismo guardia de siempre (sesion, nombre desde profiles, nunca el
-- correo, 1-500 caracteres, 5 s entre mensajes) con candado por
-- usuario para que el freno no se salte con inserciones simultaneas.
create or replace function public.guard_live_chat_message()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  last_message timestamptz;
  chosen_name text;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Debes iniciar sesión para participar en el chat.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('live_chat:' || new.user_id::text));
  select created_at into last_message
  from public.live_chat_messages
  where user_id = new.user_id
  order by created_at desc
  limit 1;
  if last_message is not null and last_message > now() - interval '5 seconds' then
    raise exception 'Espera unos segundos antes de enviar otro mensaje.';
  end if;
  select nullif(trim(p.username), '') into chosen_name
  from public.profiles p
  where p.id = new.user_id;
  if chosen_name is null or chosen_name like '%@%' then
    chosen_name := 'Aficionado';
  end if;
  new.display_name := left(chosen_name, 32);
  new.message := trim(new.message);
  if char_length(new.message) < 1 or char_length(new.message) > 500 then
    raise exception 'El mensaje debe tener entre 1 y 500 caracteres.';
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_live_chat_message()
  from public, anon, authenticated;

-- Realtime solo sobre el espejo sin user_id.
do $do$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = 'live_chat_public'
    ) then
      alter publication supabase_realtime add table public.live_chat_public;
    end if;
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = 'live_chat_messages'
    ) then
      alter publication supabase_realtime drop table public.live_chat_messages;
    end if;
  end if;
end
$do$;

commit;
