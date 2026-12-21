-- Juegos/IA/seguridad tras PR #298: el anti-spam del chat contaba
-- enlaces con esquema, www. y dominios desnudos de una lista corta
-- de TLD; un mensaje con 4+ dominios casino.win / apuestas.live /
-- x.app contaba 0 enlaces y pasaba el freno (mismo agujero que se
-- cerro para .top/.bet, con TLD que el spam usa hoy). Se amplia la
-- lista; el resto de la funcion queda tal cual estaba en
-- produccion (lock por usuario, 5 s, duplicados, 20/10 min, nombre
-- desde profiles sin correo).
--
-- Rollback: recrear guard_live_chat_message con la lista anterior
-- (com|es|net|org|io|ly|me|gg|xyz|top|info|club|site|online|bet|
-- casino); probado en transaccion con rollback antes de aplicar.

CREATE OR REPLACE FUNCTION public.guard_live_chat_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Hash normalizado: espacios repetidos y caracteres de ancho cero
  -- no crean un mensaje "distinto" para el freno de duplicados.
  v_hash := pg_catalog.md5(pg_catalog.regexp_replace(
    pg_catalog.translate(lower(new.message),
      E'\u200b\u200c\u200d\ufeff', ''),
    '\s+', ' ', 'g'));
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
  -- Enlaces con y sin esquema: bit.ly/..., t.me/... o casino.top
  -- no llevan https:// ni www. y pasaban el freno de spam. La URL
  -- completa se consume entera para no contar su dominio dos veces.
  link_count := (
    select count(*) from pg_catalog.regexp_matches(
      lower(new.message),
      '(https?://[^[:space:]]+|www\.[^[:space:]]+|[a-z0-9][a-z0-9-]*\.(com|es|net|org|io|ly|me|gg|xyz|top|info|club|site|online|bet|casino|win|live|app|tv|co|cc|pro|vip|fun|click|link|buzz|rest|monster|sbs|ru|su|tk|ml|ga|cf|gq|pw|icu|bond|cyou|cfd|autos|boats|homes|makeup|skin|hair|quest)(/[^[:space:]]*)?)',
      'g'));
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
