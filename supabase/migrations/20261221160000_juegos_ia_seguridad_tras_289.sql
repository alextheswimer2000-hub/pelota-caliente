-- Juegos/IA/seguridad tras PR #289: auditoria en produccion (RLS
-- 86/86, secdef con search_path, anon acotado) y sondas al agente.
--
-- Hallazgos reales:
-- 1. Basket: basketball_send_friend_request comprobaba el tope de 20
--    solicitudes pendientes y el enfriamiento de rechazadas sin
--    serializar al emisor; llamadas concurrentes a destinatarios
--    distintos saltaban el tope (la pareja ya la protege el indice
--    unico pending). Advisory lock por emisor, funcion recreada tal
--    cual estaba en produccion + esa linea.
-- 2. Fantasy: fantasy_leagues concedia SELECT de owner_id e
--    invite_code a authenticated y la policy deja leer las ligas
--    publicas a cualquier autenticado: el user_id del dueno de la
--    Liga Global y su invite_code eran legibles por cualquier
--    cuenta. El cliente solo usa invite_code para las ligas donde
--    ya es miembro (mostrar/copiar/compartir) y no usa owner_id:
--    nueva RPC fantasy_my_leagues (solo ligas del equipo propio,
--    con invite_code) y se revocan ambas columnas. create/join ya
--    devolvian el codigo por RPC, sin cambio.
--
-- Rollback: restaurar basketball_send_friend_request de produccion
-- anterior (sin lock), drop function fantasy_my_leagues(uuid) y
-- grant select on public.fantasy_leagues to authenticated (el
-- grant de tabla original); el cliente anterior seguiria
-- funcionando.

CREATE OR REPLACE FUNCTION public.basketball_send_friend_request(p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_target uuid; v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para añadir amigos.';
  end if;
  -- Serializa al emisor: sin esto, envios concurrentes a
  -- destinatarios distintos leen el mismo count y saltan el tope
  -- de 20 pendientes (y el enfriamiento de rechazadas).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(
    'basketball_friend_request:' || auth.uid()::text));
  if length(trim(coalesce(p_username, ''))) < 3 then
    raise exception 'Introduce un nombre de usuario de al menos 3 caracteres.';
  end if;
  select p.id into v_target from public.profiles p
   where lower(p.username) = lower(trim(p_username)) limit 1;
  if v_target is null then raise exception 'No encontramos ese jugador.'; end if;
  if v_target = auth.uid() then
    raise exception 'No puedes enviarte una solicitud a ti mismo.';
  end if;
  if exists (select 1 from public.basketball_friends f
              where f.user_low = least(auth.uid(), v_target)
                and f.user_high = greatest(auth.uid(), v_target)) then
    raise exception 'Este jugador ya está entre tus amigos.';
  end if;
  if exists (select 1 from public.basketball_friend_requests r
              where r.sender_id = v_target and r.recipient_id = auth.uid()
                and r.status = 'pending') then
    raise exception 'Este jugador ya te ha enviado una solicitud. Revisa las recibidas.';
  end if;
  if exists (select 1 from public.basketball_friend_requests r
              where r.sender_id = auth.uid() and r.recipient_id = v_target
                and r.status = 'rejected'
                and r.responded_at > now() - interval '7 days') then
    raise exception 'Este jugador rechazó tu solicitud hace poco. Espera unos días antes de volver a intentarlo.';
  end if;
  if (select count(*) from public.basketball_friend_requests r
       where r.sender_id = auth.uid() and r.status = 'pending') >= 20 then
    raise exception 'Tienes 20 solicitudes pendientes: espera a que respondan antes de enviar más.';
  end if;
  insert into public.basketball_friend_requests(sender_id, recipient_id)
  values (auth.uid(), v_target)
  on conflict (sender_id, recipient_id) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then raise exception 'Ya has enviado una solicitud pendiente.'; end if;
  return jsonb_build_object('sent', true);
end;
$function$;

revoke all on function public.basketball_send_friend_request(text)
  from public, anon;
grant execute on function public.basketball_send_friend_request(text)
  to authenticated;

-- Ligas del equipo propio con su invite_code (mostrar/copiar/
-- compartir en Fantasy). Sin owner_id: el cliente no lo usa y no
-- debe salir el user_id del dueno de ninguna liga.
create or replace function public.fantasy_my_leagues(p_team_id uuid)
 returns table (
   id uuid,
   name text,
   invite_code text,
   competition_slug text,
   is_public boolean
 )
 language sql
 security definer
 set search_path to ''
as $function$
  select l.id, l.name, l.invite_code, l.competition_slug, l.is_public
    from public.league_members m
    join public.fantasy_teams t on t.id = m.team_id
    join public.fantasy_leagues l on l.id = m.league_id
   where m.team_id = p_team_id
     and t.user_id = auth.uid()
   order by l.is_public desc, l.name;
$function$;

revoke all on function public.fantasy_my_leagues(uuid) from public, anon;
grant execute on function public.fantasy_my_leagues(uuid) to authenticated;

-- owner_id e invite_code dejan de ser legibles: el grant era a
-- nivel tabla (authenticated=r), asi que se revoca entero y se
-- concede solo por las columnas seguras. La Liga Global (publica)
-- ya no expone a su dueno ni su codigo a cualquier cuenta.
revoke select on public.fantasy_leagues from authenticated;
grant select (id, competition_slug, name, is_public, created_at)
  on public.fantasy_leagues to authenticated;
