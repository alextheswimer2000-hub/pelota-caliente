-- Persistent short-lived cache and shared rate limits for the public live-scores proxy.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.live_scores_cache (
  cache_key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null,
  expires_at timestamptz not null,
  stale_until timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table private.live_scores_cache enable row level security;
revoke all on table private.live_scores_cache from public, anon, authenticated;
grant select, insert, update, delete on table private.live_scores_cache to service_role;

create table if not exists private.live_scores_rate_limits (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table private.live_scores_rate_limits enable row level security;
revoke all on table private.live_scores_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table private.live_scores_rate_limits to service_role;

create or replace function public.consume_live_scores_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer;
begin
  if p_key is null or length(p_key) < 8 or length(p_key) > 160
     or p_limit < 1 or p_limit > 1000
     or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'Parámetros de limitación no válidos.';
  end if;

  insert into private.live_scores_rate_limits as current_bucket
    (bucket_key, window_started_at, request_count, updated_at)
  values (p_key, now(), 1, now())
  on conflict (bucket_key) do update
  set window_started_at = case
        when current_bucket.window_started_at <= now() - make_interval(secs => p_window_seconds)
        then now() else current_bucket.window_started_at end,
      request_count = case
        when current_bucket.window_started_at <= now() - make_interval(secs => p_window_seconds)
        then 1 else current_bucket.request_count + 1 end,
      updated_at = now()
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$function$;

create or replace function public.get_live_scores_cache(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'payload', c.payload,
    'fetched_at', c.fetched_at,
    'fresh', c.expires_at > now()
  )
  from private.live_scores_cache c
  where c.cache_key = p_key
    and c.stale_until > now()
  limit 1;
$function$;

create or replace function public.put_live_scores_cache(
  p_key text,
  p_payload jsonb,
  p_fetched_at timestamptz,
  p_ttl_seconds integer default 15
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_key is null or length(p_key) < 1 or length(p_key) > 160
     or p_payload is null
     or p_ttl_seconds < 5 or p_ttl_seconds > 120 then
    raise exception 'Parámetros de caché no válidos.';
  end if;

  insert into private.live_scores_cache
    (cache_key, payload, fetched_at, expires_at, stale_until, updated_at)
  values
    (p_key, p_payload, coalesce(p_fetched_at, now()),
     now() + make_interval(secs => p_ttl_seconds),
     now() + interval '10 minutes', now())
  on conflict (cache_key) do update
  set payload = excluded.payload,
      fetched_at = excluded.fetched_at,
      expires_at = excluded.expires_at,
      stale_until = excluded.stale_until,
      updated_at = now();
end;
$function$;

revoke all on function public.consume_live_scores_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.get_live_scores_cache(text) from public, anon, authenticated;
revoke all on function public.put_live_scores_cache(text, jsonb, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.consume_live_scores_rate_limit(text, integer, integer) to service_role;
grant execute on function public.get_live_scores_cache(text) to service_role;
grant execute on function public.put_live_scores_cache(text, jsonb, timestamptz, integer) to service_role;

-- This is a trigger-only function. It must not be callable as a public RPC.
-- All referenced objects are schema-qualified so an empty search_path is safe.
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

  token := auth.jwt();
  chosen_name := coalesce(
    nullif(trim(token->'user_metadata'->>'display_name'), ''),
    nullif(split_part(coalesce(token->>'email',''), '@', 1), ''),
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
