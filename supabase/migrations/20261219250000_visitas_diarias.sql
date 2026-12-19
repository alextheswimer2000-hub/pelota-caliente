-- Contador de visitas diarias visible en la portada, con privacidad.
--
-- Diseno (sin cookies, sin fingerprinting, sin IP en claro):
-- - El navegador solo guarda en localStorage la fecha del ultimo dia
--   contado (clave pc_visita_dia_v1, sin identificador) y envia un
--   token aleatorio efimero, generado en memoria y no guardado.
-- - En servidor solo se conserva el total agregado por dia
--   (visitas_diarias). Para deduplicar y poner un tope anti-inflado
--   por red se guardan hashes HMAC-SHA256 con una sal aleatoria que
--   rota cada dia; la IP se usa de forma transitoria dentro de la
--   funcion y nunca se almacena. Hashes y sal se borran en cuanto
--   pasa un dia completo, asi que no sirven para seguir a nadie
--   entre dias ni para reconstruir la IP una vez borrada la sal.
-- - Anti-inflado razonable, no perfecto: una visita por navegador y
--   dia (marcador local + token unico), maximo 10 visitas contadas
--   por red y dia (una casa o una oficina no cuenta como cientos
--   aunque se borre el almacenamiento o se generen tokens) y tope
--   global diario. Quien rote de red/VPN puede seguir sumando: es
--   un contador de audiencia orientativo, no una metrica de pago.
-- - Tablas con RLS activado, sin politicas y sin grants para
--   anon/authenticated: el unico acceso es por estas dos RPC
--   security definer con search_path vacio.
-- Idempotente. Rollback: drop function public.registrar_visita(text),
-- public.visitas_hoy() y drop table visitas_dedupe, visitas_red_dia,
-- visitas_sal, visitas_diarias (en ese orden).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.visitas_diarias (
  dia date primary key,
  visitas bigint not null default 0 check (visitas >= 0)
);

create table if not exists public.visitas_dedupe (
  dia date not null,
  token_hash bytea not null,
  primary key (dia, token_hash)
);

create table if not exists public.visitas_red_dia (
  dia date not null,
  red_hash bytea not null,
  conteo integer not null default 0 check (conteo >= 0),
  primary key (dia, red_hash)
);

create table if not exists public.visitas_sal (
  dia date primary key,
  sal bytea not null
);

alter table public.visitas_diarias enable row level security;
alter table public.visitas_dedupe enable row level security;
alter table public.visitas_red_dia enable row level security;
alter table public.visitas_sal enable row level security;

revoke all on table public.visitas_diarias from public, anon, authenticated;
revoke all on table public.visitas_dedupe from public, anon, authenticated;
revoke all on table public.visitas_red_dia from public, anon, authenticated;
revoke all on table public.visitas_sal from public, anon, authenticated;

comment on table public.visitas_diarias is
  'Total agregado de visitas por dia (Europe/Madrid). Sin datos personales.';
comment on table public.visitas_dedupe is
  'Hash del token efimero del dia para no contar dos veces la misma visita. Se borra al pasar un dia completo.';
comment on table public.visitas_red_dia is
  'Hash HMAC de la red con sal diaria y conteo, solo para el tope anti-inflado por red. Sin IP en claro; se borra al pasar un dia completo.';
comment on table public.visitas_sal is
  'Sal aleatoria diaria de los hashes de visitas. Se borra al pasar un dia completo.';

create or replace function public.visitas_hoy()
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_visitas bigint;
begin
  select visitas into v_visitas
    from public.visitas_diarias where dia = v_dia;
  return jsonb_build_object(
    'dia', v_dia,
    'visitas', coalesce(v_visitas, 0),
    'contado', false);
end;
$$;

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
  -- y no se guarda ni se devuelve. Solo cabeceras que pone el borde
  -- de Supabase/Cloudflare y el cliente no puede falsear (probado en
  -- produccion el 2026-12-19: cf-connecting-ip y sb-forwarded-for
  -- llegan puestos por el borde, y la ultima entrada de
  -- x-forwarded-for coincide con cf-connecting-ip; la primera
  -- entrada y x-real-ip si las puede inventar el cliente, asi que
  -- no se usan).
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

  return jsonb_build_object(
    'dia', v_dia, 'visitas', v_visitas, 'contado', true);
end;
$$;

revoke all on function public.visitas_hoy() from public;
revoke all on function public.registrar_visita(text) from public;
grant execute on function public.visitas_hoy() to anon, authenticated;
grant execute on function public.registrar_visita(text) to anon, authenticated;
