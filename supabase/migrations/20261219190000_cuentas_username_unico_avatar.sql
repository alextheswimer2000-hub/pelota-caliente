-- Cuentas Pelota Caliente: username único sincronizado y avatar en profiles.
-- La fuente de verdad de la identidad pública es public.profiles.
-- Nunca se usa el correo (ni su prefijo) como nombre visible.

-- Avatar elegido (emoji) junto al username.
alter table public.profiles
  add column if not exists avatar_choice text not null default '⚽';
alter table public.profiles
  drop constraint if exists profiles_avatar_choice_allowed;
alter table public.profiles
  add constraint profiles_avatar_choice_allowed
  check (avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥'));

-- Unicidad sin distinguir mayúsculas (la exacta ya existía).
create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

-- Relleno: avatar desde metadatos si era válido.
update public.profiles p
set avatar_choice = u.raw_user_meta_data->>'avatar_choice'
from auth.users u
where u.id = p.id
  and u.raw_user_meta_data->>'avatar_choice' in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥');

-- Relleno: perfiles automáticos manager_xxxxxx adoptan el nombre elegido al
-- registrarse si es válido y está libre. El resto conserva su username de
-- profiles y el cliente sincroniza los metadatos desde ahí.
update public.profiles p
set username = coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'display_name')
from auth.users u
where u.id = p.id
  and p.username like 'manager\_%'
  and coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'display_name')
      ~ '^[A-Za-z0-9_.-]{3,24}$'
  and not exists (
    select 1 from public.profiles other
    where other.id <> p.id
      and lower(other.username) = lower(coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'display_name'))
  );

-- Alta de usuario: respeta el username elegido (username o display_name),
-- lo sanea al formato público y, si está ocupado, añade sufijo corto.
-- Jamás deriva el nombre del correo.
create or replace function public.handle_new_fantasy_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  raw_name text;
  base_name text;
  candidate text;
  chosen_avatar text;
  attempt integer := 0;
begin
  raw_name := coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''),
                       nullif(trim(new.raw_user_meta_data->>'display_name'), ''));
  base_name := left(regexp_replace(coalesce(raw_name, ''), '[^A-Za-z0-9_.-]', '', 'g'), 24);
  if base_name !~ '^[A-Za-z0-9_.-]{3,24}$' then
    base_name := 'manager';
  end if;
  chosen_avatar := case
    when new.raw_user_meta_data->>'avatar_choice' in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥')
      then new.raw_user_meta_data->>'avatar_choice'
    else '⚽' end;
  candidate := base_name;
  loop
    begin
      insert into public.profiles (id, username, avatar_choice)
      values (new.id, candidate, chosen_avatar)
      on conflict (id) do nothing;
      exit;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt > 20 then
        candidate := 'manager_' || left(new.id::text, 6);
        insert into public.profiles (id, username, avatar_choice)
        values (new.id, candidate, chosen_avatar)
        on conflict do nothing;
        exit;
      end if;
      candidate := left(base_name, 19) || '_' ||
                   substr(md5(new.id::text || ':' || attempt::text), 1, 4);
    end;
  end loop;
  return new;
end;
$function$;

-- Cambio de username/avatar con unicidad validada en servidor.
create or replace function public.claim_username(p_username text, p_avatar text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_username, ''));
  v_avatar text := coalesce(nullif(trim(coalesce(p_avatar, '')), ''), '⚽');
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para guardar tu perfil.';
  end if;
  if v_name !~ '^[A-Za-z0-9_.-]{3,24}$' then
    raise exception 'Nombre de usuario no válido: 3 a 24 caracteres, letras, números, punto, guion o guion bajo, sin espacios.';
  end if;
  if v_avatar not in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then
    v_avatar := '⚽';
  end if;
  begin
    insert into public.profiles (id, username, avatar_choice)
    values (v_uid, v_name, v_avatar)
    on conflict (id) do update
      set username = excluded.username,
          avatar_choice = excluded.avatar_choice;
  exception when unique_violation then
    raise exception 'Ese nombre de usuario ya está en uso. Prueba con otro.';
  end;
  return jsonb_build_object('username', v_name, 'avatar_choice', v_avatar);
end;
$function$;

revoke all on function public.claim_username(text, text) from public, anon;
grant execute on function public.claim_username(text, text) to authenticated;

-- Chat: el nombre visible sale solo de profiles (sin respaldo de metadatos).
create or replace function public.guard_live_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  last_message timestamptz;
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

revoke all on function public.guard_live_chat_message() from public, anon, authenticated;

-- Récords de Basket/Juegos: player_name lo fija el servidor desde profiles,
-- ignore lo que mande el cliente (antes podía ser el prefijo del correo).
create or replace function public.guard_basketball_score_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  chosen_name text;
begin
  select nullif(trim(p.username), '') into chosen_name
  from public.profiles p
  where p.id = new.user_id;
  if chosen_name is not null and chosen_name not like '%@%' then
    new.player_name := left(chosen_name, 24);
  elsif new.player_name is null or trim(new.player_name) = '' or new.player_name like '%@%' then
    new.player_name := 'Jugador';
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_basketball_score_name() from public, anon, authenticated;

drop trigger if exists basketball_scores_guard_name on public.basketball_scores;
create trigger basketball_scores_guard_name
  before insert on public.basketball_scores
  for each row execute function public.guard_basketball_score_name();

-- Limpieza de nombres visibles históricos que contuvieran un correo.
update public.basketball_scores s
set player_name = coalesce(
      (select left(p.username, 24) from public.profiles p where p.id = s.user_id), 'Jugador')
where s.player_name like '%@%';

update public.live_chat_messages m
set display_name = coalesce(
      (select left(p.username, 32) from public.profiles p where p.id = m.user_id), 'Aficionado')
where m.display_name like '%@%';
