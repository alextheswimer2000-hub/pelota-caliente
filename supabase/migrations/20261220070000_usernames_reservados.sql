-- Usernames reservados anti-suplantacion (2026-12-20).
-- Revisado en produccion antes de tocar nada:
-- - claim_username solo validaba formato y unicidad: cualquiera podia
--   llamarse "admin", "soporte" o "pelotacaliente" y escribir en el
--   chat en directo o aparecer en rankings/amigos como si fuera la
--   marca o la administracion.
-- - handle_new_fantasy_user aceptaba ese nombre al registrarse, y si
--   el nombre elegido era invalido caia a "manager" a secas, que es
--   justo uno de los nombres genericos que se reservan.
-- - En produccion hay 2 perfiles y ninguno usa un nombre reservado,
--   asi que la constraint nueva no rompe datos existentes.
-- La comparacion normaliza quitando punto/guion/guion bajo y pasando
-- a minusculas: "pelota.caliente", "Pelota_Caliente" y
-- "pelotacaliente" son el mismo nombre a ojos de cualquiera.
-- Rollback: drop constraint profiles_username_not_reserved y volver
-- a las versiones anteriores de claim_username y
-- handle_new_fantasy_user (migracion 20261219190000).

begin;

alter table public.profiles
  drop constraint if exists profiles_username_not_reserved;
alter table public.profiles
  add constraint profiles_username_not_reserved
  check (
    username is null
    or lower(regexp_replace(username, '[._-]', '', 'g')) not in (
      'admin', 'administrador', 'administracion', 'soporte',
      'pelotacaliente', 'pelotacalientees', 'cuentaoficial',
      'pelotacalienteoficial', 'oficial', 'moderador', 'moderacion',
      'staff', 'sistema', 'root', 'aficionado', 'manager', 'jugador'
    )
  );

-- Cambio de username/avatar: mismo rechazo con mensaje claro.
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
  if lower(regexp_replace(v_name, '[._-]', '', 'g')) in (
    'admin', 'administrador', 'administracion', 'soporte',
    'pelotacaliente', 'pelotacalientees', 'cuentaoficial',
    'pelotacalienteoficial', 'oficial', 'moderador', 'moderacion',
    'staff', 'sistema', 'root', 'aficionado', 'manager', 'jugador'
  ) then
    raise exception 'Ese nombre de usuario está reservado para Pelota Caliente. Elige otro.';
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

-- Alta de usuario: un nombre reservado o invalido ya no se adopta;
-- se cae a manager_pc (con sufijo si esta ocupado), nunca al correo.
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
  if base_name !~ '^[A-Za-z0-9_.-]{3,24}$'
     or lower(regexp_replace(base_name, '[._-]', '', 'g')) in (
       'admin', 'administrador', 'administracion', 'soporte',
       'pelotacaliente', 'pelotacalientees', 'cuentaoficial',
       'pelotacalienteoficial', 'oficial', 'moderador', 'moderacion',
       'staff', 'sistema', 'root', 'aficionado', 'manager', 'jugador'
     ) then
    base_name := 'manager_pc';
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

revoke all on function public.handle_new_fantasy_user()
  from public, anon, authenticated;

commit;
