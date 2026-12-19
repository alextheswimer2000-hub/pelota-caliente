-- Contador de visitas diarias SOLO para administracion (privado).
--
-- Antes el total de hoy era publico: cualquier visitante podia leerlo
-- en la portada y tambien llamando a las RPC visitas_hoy /
-- registrar_visita con la clave publicable. Ahora el control es de
-- servidor, no solo esconder la pastilla en el cliente:
-- - Tabla public.administradores (user_id) con RLS activado, sin
--   politicas y sin grants para anon/authenticated: nadie puede
--   leerla ni escribirla desde la web, y ningun correo ni user_id
--   de administracion aparece en el codigo publico.
-- - public.es_administrador() comprueba auth.uid() (el JWT de la
--   sesion, verificado por Supabase) contra esa tabla.
-- - visitas_hoy() solo devuelve la cifra a una sesion administradora
--   y deja de estar concedida a anon. Al resto (anonimo o cuenta
--   normal) les devuelve {dia, privado: true}, sin la cifra.
-- - registrar_visita() sigue contando para todo el mundo (anonimo
--   incluido, con los mismos topes anti-inflado), pero su respuesta
--   ya no incluye el total salvo para administracion: todos sus
--   retornos pasan por visitas_hoy(), que filtra la cifra.
-- El conteo y su privacidad no cambian (ver la migracion
-- 20261219250000_visitas_diarias.sql).
--
-- Activacion para una cuenta (sin claves ni datos en el repo): con
-- acceso a la base de datos (panel SQL de Supabase o el conector),
-- ejecutar una vez, poniendo el username publico de la cuenta:
--   insert into public.administradores (user_id)
--   select id from public.profiles where username = '<username>'
--   on conflict (user_id) do nothing;
-- Para retirar el acceso:
--   delete from public.administradores
--   where user_id = (select id from public.profiles
--                    where username = '<username>');
-- En produccion la cuenta propietaria ya quedo activada asi el
-- 2026-12-20; esta migracion no siembra ninguna cuenta para no
-- publicar ningun identificador en el repositorio.
--
-- Idempotente. Rollback: volver a conceder visitas_hoy() a anon,
-- restaurar las definiciones de la migracion 20261219250000 y
-- drop function public.es_administrador();
-- drop table public.administradores;

create table if not exists public.administradores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);

alter table public.administradores enable row level security;

revoke all on table public.administradores from public, anon, authenticated;

comment on table public.administradores is
  'Cuentas con acceso de administracion (p. ej. ver el contador de visitas). Sin acceso desde la web: solo se consulta dentro de RPC security definer.';

create or replace function public.es_administrador()
returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (
    select 1 from public.administradores
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.es_administrador() from public, anon, authenticated;

comment on function public.es_administrador() is
  'True solo si la sesion actual (auth.uid()) esta en administradores. Sin grant para anon/authenticated: solo la usan las RPC security definer.';

create or replace function public.visitas_hoy()
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_visitas bigint;
begin
  -- La cifra es privada: sin sesion administradora no sale de aqui.
  if not public.es_administrador() then
    return jsonb_build_object('dia', v_dia, 'privado', true);
  end if;
  select visitas into v_visitas
    from public.visitas_diarias where dia = v_dia;
  return jsonb_build_object(
    'dia', v_dia,
    'visitas', coalesce(v_visitas, 0),
    'contado', false);
end;
$$;

-- registrar_visita: misma logica de conteo que la migracion
-- 20261219250000 (token efimero, sal diaria, tope por red y tope
-- global); lo unico que cambia es que ningun retorno lleva la cifra
-- salvo para administracion, porque todos pasan por visitas_hoy()
-- filtrada y el retorno de exito tambien.
create or replace function public.registrar_visita(p_token text)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_headers jsonb := '{}'::jsonb;
  v_red text;
  v_sal bytea;
  v_token_hash bytea;
  v_red_hash bytea;
  v_insertado boolean;
  v_conteo_red integer;
  v_visitas bigint;
begin
  -- Limpieza: hashes y sal de hace mas de un dia completo fuera.
  delete from public.visitas_dedupe where dia < v_dia - 1;
  delete from public.visitas_red_dia where dia < v_dia - 1;
  delete from public.visitas_sal where dia < v_dia - 1;

  if p_token is null or p_token !~ '^[a-f0-9]{32,64}$' then
    return public.visitas_hoy() || jsonb_build_object('motivo', 'token_no_valido');
  end if;

  insert into public.visitas_sal (dia, sal)
  values (v_dia, extensions.gen_random_bytes(32))
  on conflict (dia) do nothing;
  select sal into v_sal from public.visitas_sal where dia = v_dia;

  -- La red solo vive en esta variable: se hashea con la sal del dia
  -- y no se guarda ni se devuelve (solo cabeceras puestas por el
  -- borde de Supabase/Cloudflare, ver migracion 20261219250000).
  begin
    v_headers := coalesce(
      nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_red := coalesce(
    nullif(btrim(v_headers ->> 'cf-connecting-ip'), ''),
    nullif(btrim(v_headers ->> 'sb-forwarded-for'), ''),
    nullif(btrim(split_part(
      coalesce(v_headers ->> 'x-forwarded-for', ''), ',',
      greatest(array_length(string_to_array(
        coalesce(v_headers ->> 'x-forwarded-for', ','), ','), 1), 1))), ''),
    'sin-red');
  if length(v_red) > 64 or v_red ~ '\s' then
    v_red := 'sin-red';
  end if;

  v_token_hash := extensions.hmac(
    convert_to(p_token, 'UTF8'), v_sal, 'sha256');
  v_red_hash := extensions.hmac(
    convert_to(v_red, 'UTF8'), v_sal, 'sha256');

  -- Mismo token otra vez (reintento, doble carga): no cuenta doble
  -- y tampoco consume cupo de red.
  insert into public.visitas_dedupe (dia, token_hash)
  values (v_dia, v_token_hash)
  on conflict (dia, token_hash) do nothing
  returning true into v_insertado;
  if not coalesce(v_insertado, false) then
    return public.visitas_hoy() || jsonb_build_object('motivo', 'ya_contada');
  end if;

  -- Tope por red y dia: borrar el almacenamiento o fabricar tokens
  -- desde la misma red no infla el contador mas alla de 10.
  insert into public.visitas_red_dia (dia, red_hash, conteo)
  values (v_dia, v_red_hash, 1)
  on conflict (dia, red_hash) do update
    set conteo = public.visitas_red_dia.conteo + 1
    where public.visitas_red_dia.conteo < 10
  returning conteo into v_conteo_red;
  if v_conteo_red is null then
    return public.visitas_hoy() || jsonb_build_object('motivo', 'tope_red');
  end if;

  -- Tope global diario como ultima red de seguridad.
  insert into public.visitas_diarias (dia, visitas)
  values (v_dia, 1)
  on conflict (dia) do update
    set visitas = public.visitas_diarias.visitas + 1
    where public.visitas_diarias.visitas < 200000
  returning visitas into v_visitas;
  if v_visitas is null then
    return public.visitas_hoy() || jsonb_build_object('motivo', 'tope_dia');
  end if;

  -- Contada. La cifra solo viaja si la sesion es administradora.
  return public.visitas_hoy() || jsonb_build_object('contado', true);
end;
$$;

revoke all on function public.visitas_hoy() from public, anon;
revoke all on function public.registrar_visita(text) from public;
grant execute on function public.visitas_hoy() to authenticated;
grant execute on function public.registrar_visita(text) to anon, authenticated;
