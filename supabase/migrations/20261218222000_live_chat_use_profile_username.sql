-- Use the chosen public username in chat; never expose an email prefix as a display name.
create or replace function public.guard_live_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  last_message timestamptz;
  token jsonb;
  chosen_name text;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Debes iniciar sesión para participar en el chat.';
  end if;

  select created_at into last_message
  from public.live_chat_messages
  where user_id = new.user_id
  order by created_at desc
  limit 1;

  if last_message is not null and last_message > now() - interval '5 seconds' then
    raise exception 'Espera unos segundos antes de enviar otro mensaje.';
  end if;

  select nullif(trim(p.username), '')
  into chosen_name
  from public.profiles p
  where p.id = new.user_id;

  token := auth.jwt();
  chosen_name := coalesce(
    nullif(trim(chosen_name), ''),
    nullif(trim(token->'user_metadata'->>'username'), ''),
    nullif(trim(token->'user_metadata'->>'display_name'), ''),
    'Aficionado'
  );

  new.display_name := left(chosen_name, 32);
  new.message := trim(new.message);
  if char_length(new.message) < 1 or char_length(new.message) > 500 then
    raise exception 'El mensaje debe tener entre 1 y 500 caracteres.';
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_live_chat_message() from public, anon, authenticated;
