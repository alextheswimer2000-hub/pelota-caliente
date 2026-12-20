-- Chat: integridad anti-spam (2026-12-20).
-- Revisado en produccion antes de tocar nada (guard_live_chat_message
-- vigente de la migracion 20261220030000):
-- - El cliente con sesion tiene INSERT por columnas en
--   live_chat_messages, incluida created_at (el id es identity always,
--   ese ya lo pone el servidor). El guardia forzaba
--   display_name desde el username del perfil (bien, sin suplantacion),
--   pero NO tocaba created_at: por PostgREST se podia insertar
--   con created_at en el pasado y saltarse el freno de 5 s, el de
--   duplicado en 2 min y el de volumen (20 en 10 min), porque los tres
--   miran created_at de los mensajes existentes. Con created_at en el
--   futuro, ademas, el mensaje quedaba clavado arriba del espejo
--   publico live_chat_public, que ordena por fecha.
-- - Borrar el propio ultimo mensaje y repostear tambien saltaba los
--   tres frenos: el guardia solo miraba mensajes que siguen existiendo.
-- Arreglo, sin tocar el uso normal ni el boton de borrar propio:
-- - El servidor pone created_at siempre (se ignora lo que mande
--   el cliente, asi el cliente actual no se rompe).
-- - Los frenos miran un registro privado de intentos
--   (live_chat_rate_log, sin grants ni policies para anon/authenticated:
--   solo lo escribe el guardia SECURITY DEFINER), que no se borra al
--   borrar el mensaje. Se guarda solo el hash del texto, no el texto.
-- Rollback: recrear la version anterior de guard_live_chat_message
-- (migracion 20261220030000) y drop table public.live_chat_rate_log.

begin;

create table if not exists public.live_chat_rate_log (
  user_id uuid not null,
  message_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.live_chat_rate_log enable row level security;
revoke all on table public.live_chat_rate_log from anon, authenticated;

create index if not exists live_chat_rate_log_user_created_idx
  on public.live_chat_rate_log (user_id, created_at desc);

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
  v_hash text;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Debes iniciar sesión para participar en el chat.';
  end if;
  -- La fecha la pone el servidor: ni created_at en pasado para
  -- saltarse los frenos ni en futuro para clavarse arriba del chat.
  new.created_at := now();
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('live_chat:' || new.user_id::text));
  new.message := trim(new.message);
  if char_length(new.message) < 1 or char_length(new.message) > 500 then
    raise exception 'El mensaje debe tener entre 1 y 500 caracteres.';
  end if;
  v_hash := pg_catalog.md5(lower(new.message));
  -- Los frenos miran el registro de intentos, no los mensajes vivos:
  -- borrar el propio mensaje no reinicia ningun contador.
  select created_at into last_message
  from public.live_chat_rate_log
  where user_id = new.user_id
  order by created_at desc
  limit 1;
  if last_message is not null and last_message > now() - interval '5 seconds' then
    raise exception 'Espera unos segundos antes de enviar otro mensaje.';
  end if;
  if exists (
    select 1 from public.live_chat_rate_log
    where user_id = new.user_id
      and created_at > now() - interval '2 minutes'
      and message_hash = v_hash
  ) then
    raise exception 'Espera: ese mensaje ya lo has enviado hace nada.';
  end if;
  select count(*) into recent_count
  from public.live_chat_rate_log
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
  select nullif(trim(p.username), '') into chosen_name
  from public.profiles p
  where p.id = new.user_id;
  if chosen_name is null or chosen_name like '%@%' then
    chosen_name := 'Aficionado';
  end if;
  new.display_name := left(chosen_name, 32);
  insert into public.live_chat_rate_log (user_id, message_hash, created_at)
  values (new.user_id, v_hash, new.created_at);
  -- Limpieza oportunista: el registro solo sirve para las ventanas
  -- de 10 minutos; un dia de margen sobra.
  delete from public.live_chat_rate_log
  where user_id = new.user_id
    and created_at < now() - interval '1 day';
  return new;
end;
$function$;

commit;
