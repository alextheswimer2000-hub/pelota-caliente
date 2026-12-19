-- Chat: la tabla original deja de ser legible por cualquiera con sesion
-- y anti-spam de volumen/duplicados/enlaces (2026-12-20).
-- Revisado en produccion antes de tocar nada:
-- - La #214 dejo el espejo publico live_chat_public sin user_id para
--   carga y realtime, y la #211 recorto las columnas de anon. Pero
--   live_chat_messages seguia con policy SELECT qual=true para
--   anon+authenticated y grant SELECT de la columna user_id a
--   authenticated: cualquier usuario con sesion podia pedir por
--   PostgREST el user_id, el nombre y el mensaje de TODOS los
--   mensajes, justo el dato que el espejo queria dejar de exponer.
-- - El cliente actual solo necesita de la tabla original: insertar
--   (con sesion), leer los ids de sus propios mensajes para marcar
--   el boton de borrar, y borrar los propios. La lectura publica va
--   por live_chat_public. Asi que SELECT queda solo para el autor.
-- - Anti-spam: el freno era solo 5 s entre mensajes (720/hora por
--   cuenta, suficiente para tapar el chat, que ensena los ultimos
--   50). Se anaden, sin tocar el uso normal: mismo mensaje repetido
--   en 2 min fuera, maximo 20 mensajes en 10 min por usuario y
--   maximo 3 enlaces por mensaje.
-- Rollback: recrear la policy "Anyone can read live chat" qual=true
-- y la version anterior de guard_live_chat_message (migracion
-- 20261220010000); el indice puede quedarse.

begin;

drop policy if exists "Anyone can read live chat"
  on public.live_chat_messages;
drop policy if exists "Users can read own live chat"
  on public.live_chat_messages;
create policy "Users can read own live chat"
  on public.live_chat_messages
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Sin lectura anonima de la tabla original: lo publico es el espejo.
revoke select on table public.live_chat_messages from anon;

-- El guardia consulta por usuario y fecha (ultimo mensaje, volumen,
-- duplicados) y el cliente carga los ids propios igual: indice para
-- que no escanee todo el chat cuando crezca.
create index if not exists live_chat_messages_user_created_idx
  on public.live_chat_messages (user_id, created_at desc);

create or replace function public.guard_live_chat_message()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  last_message timestamptz;
  chosen_name text;
  recent_count integer;
  link_count integer;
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
  -- Mismo texto otra vez en 2 minutos: flood clasico de copiar/pegar.
  if exists (
    select 1 from public.live_chat_messages
    where user_id = new.user_id
      and created_at > now() - interval '2 minutes'
      and lower(trim(message)) = lower(new.message)
  ) then
    raise exception 'Espera: ese mensaje ya lo has enviado hace nada.';
  end if;
  -- Volumen: 20 en 10 minutos es un mensaje cada 30 s de media, de
  -- sobra para comentar un partido y lejos de tapar el chat.
  select count(*) into recent_count
  from public.live_chat_messages
  where user_id = new.user_id
    and created_at > now() - interval '10 minutes';
  if recent_count >= 20 then
    raise exception 'Espera unos minutos: has enviado muchos mensajes seguidos.';
  end if;
  link_count := (
    select count(*) from pg_catalog.regexp_matches(
      lower(new.message), '(https?://|www\.)', 'g'));
  if link_count > 3 then
    raise exception 'Espera: demasiados enlaces en un solo mensaje (spam).';
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_live_chat_message()
  from public, anon, authenticated;

commit;
