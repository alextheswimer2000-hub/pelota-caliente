-- Suscripción por correo «Recibe lo mejor del día».
--
-- Diseño (privacidad y antiabuso):
-- - Solo se guarda el correo (en minúsculas), el estado, cuándo dio
--   el consentimiento expreso, cuándo se dio de baja, la página de
--   origen y el hash SHA-256 del token de baja. El token en claro
--   solo lo recibe el navegador que se suscribe (y puede guardarlo
--   para la baja en un toque); en servidor nunca queda en claro.
-- - La baja exige correo + token: nadie puede dar de baja a otra
--   persona solo sabiendo su correo. La respuesta es genérica en
--   todos los casos para no revelar si un correo está suscrito.
-- - Alta duplicada de un correo ya activo: respuesta genérica sin
--   token nuevo (no se revela ni se pisa la suscripción existente).
-- - Tope antiabuso por red y día (5 altas/bajas) con hashes HMAC y
--   sal que rota a diario, igual que el contador de visitas: la IP
--   se usa de forma transitoria y nunca se guarda en claro; hashes
--   y sal se borran al pasar un día completo.
-- - Sin doble opt-in todavía: no hay proveedor de correo conectado,
--   así que de momento no se envía ningún correo. Cuando se conecte
--   uno, la confirmación por correo debe añadirse antes del primer
--   envío (queda anotado en la política de privacidad).
-- - Tablas con RLS activado, sin políticas y sin grants para
--   anon/authenticated: el único acceso es por estas dos RPC
--   security definer con search_path vacío.
-- Idempotente. Rollback: drop function public.suscribir_correo(
-- text, boolean, text), public.baja_correo(text, text) y drop table
-- suscripciones_red_dia, suscripciones_sal, suscripciones_correo.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.suscripciones_correo (
  id uuid primary key default extensions.gen_random_uuid(),
  email text not null unique
    check (email = lower(email) and length(email) between 5 and 254),
  estado text not null default 'activa'
    check (estado in ('activa', 'baja')),
  consentimiento_at timestamptz not null default now(),
  baja_at timestamptz,
  origen text check (origen is null or length(origen) <= 80),
  token_baja_hash bytea,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);

create table if not exists public.suscripciones_sal (
  dia date primary key,
  sal bytea not null
);

create table if not exists public.suscripciones_red_dia (
  dia date not null,
  red_hash bytea not null,
  conteo integer not null default 0 check (conteo >= 0),
  primary key (dia, red_hash)
);

alter table public.suscripciones_correo enable row level security;
alter table public.suscripciones_sal enable row level security;
alter table public.suscripciones_red_dia enable row level security;

revoke all on table public.suscripciones_correo from public, anon, authenticated;
revoke all on table public.suscripciones_sal from public, anon, authenticated;
revoke all on table public.suscripciones_red_dia from public, anon, authenticated;

comment on table public.suscripciones_correo is
  'Correos suscritos al resumen diario con consentimiento expreso. Solo accesible por RPC; el token de baja se guarda hasheado.';
comment on table public.suscripciones_red_dia is
  'Hash HMAC de la red con sal diaria y conteo, solo para el tope antiabuso de altas/bajas. Sin IP en claro; se borra al pasar un día completo.';

-- Tope por red compartido por alta y baja. Devuelve false si la red
-- ya agotó su cupo de hoy. Solo cabeceras puestas por el borde de
-- Supabase/Cloudflare (cf-connecting-ip / sb-forwarded-for / última
-- entrada de x-forwarded-for), como en registrar_visita.
create or replace function public.suscripciones_cupo_red()
returns boolean
language plpgsql security definer set search_path to ''
as $$
declare
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_headers jsonb := '{}'::jsonb;
  v_red text;
  v_sal bytea;
  v_red_hash bytea;
  v_conteo integer;
begin
  delete from public.suscripciones_red_dia where dia < v_dia - 1;
  delete from public.suscripciones_sal where dia < v_dia - 1;

  insert into public.suscripciones_sal (dia, sal)
  values (v_dia, extensions.gen_random_bytes(32))
  on conflict (dia) do nothing;
  select sal into v_sal from public.suscripciones_sal where dia = v_dia;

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

  v_red_hash := extensions.hmac(
    convert_to(v_red, 'UTF8'), v_sal, 'sha256');

  insert into public.suscripciones_red_dia (dia, red_hash, conteo)
  values (v_dia, v_red_hash, 1)
  on conflict (dia, red_hash) do update
    set conteo = public.suscripciones_red_dia.conteo + 1
    where public.suscripciones_red_dia.conteo < 5
  returning conteo into v_conteo;
  return v_conteo is not null;
end;
$$;

revoke all on function public.suscripciones_cupo_red() from public, anon, authenticated;

create or replace function public.suscribir_correo(
  p_email text, p_consentimiento boolean, p_origen text default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text;
  v_estado text;
begin
  -- Sin consentimiento expreso no hay suscripción, y el correo debe
  -- tener forma válida también en servidor (no fiarse del cliente).
  if p_consentimiento is distinct from true
     or length(v_email) > 254
     or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    return jsonb_build_object('ok', false, 'motivo', 'datos_no_validos');
  end if;
  if not public.suscripciones_cupo_red() then
    return jsonb_build_object('ok', false, 'motivo', 'tope_red');
  end if;

  select estado into v_estado
    from public.suscripciones_correo where email = v_email;
  if v_estado = 'activa' then
    -- Ya estaba suscrito: ni se revela ni se rota su token.
    return jsonb_build_object('ok', true, 'estado', 'registrada');
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.suscripciones_correo
    (email, estado, consentimiento_at, baja_at, origen, token_baja_hash)
  values
    (v_email, 'activa', now(), null,
     nullif(left(btrim(coalesce(p_origen, '')), 80), ''),
     extensions.digest(v_token, 'sha256'))
  on conflict (email) do update
    set estado = 'activa',
        consentimiento_at = now(),
        baja_at = null,
        origen = excluded.origen,
        token_baja_hash = excluded.token_baja_hash,
        actualizado_at = now();
  return jsonb_build_object(
    'ok', true, 'estado', 'registrada', 'token_baja', v_token);
end;
$$;

create or replace function public.baja_correo(p_email text, p_token text)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  -- Respuesta siempre genérica: no se revela si el correo existe,
  -- si el token era bueno o si ya estaba de baja.
  if length(v_email) <= 254
     and v_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
     and coalesce(p_token, '') ~ '^[a-f0-9]{48}$'
     and public.suscripciones_cupo_red() then
    update public.suscripciones_correo
       set estado = 'baja', baja_at = now(), actualizado_at = now()
     where email = v_email
       and estado = 'activa'
       and token_baja_hash = extensions.digest(p_token, 'sha256');
  end if;
  return jsonb_build_object('ok', true, 'estado', 'baja_procesada');
end;
$$;

revoke all on function public.suscribir_correo(text, boolean, text) from public;
revoke all on function public.baja_correo(text, text) from public;
grant execute on function public.suscribir_correo(text, boolean, text)
  to anon, authenticated;
grant execute on function public.baja_correo(text, text)
  to anon, authenticated;
