-- Pelota Caliente Fantasy: esquema inicial para Supabase (PostgreSQL).
-- Ejecutar una sola vez en Supabase SQL Editor. No contiene claves ni secretos.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.competitions (
  slug text primary key check (slug in ('laliga','premier','champions')),
  name text not null
);
insert into public.competitions(slug,name) values
 ('laliga','LaLiga'),
 ('premier','Premier League'),
 ('champions','Champions League')
on conflict (slug) do update set name=excluded.name;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  provider text,
  provider_player_id text,
  name text not null,
  position text not null check (position in ('POR','DEF','MED','DEL')),
  club_name text,
  photo_url text,
  age integer,
  nationality text,
  height text,
  weight text,
  injured boolean,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(provider, provider_player_id)
);

create table if not exists public.competition_players (
  competition_slug text not null references public.competitions(slug) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  active boolean not null default true,
  primary key (competition_slug, player_id)
);

-- Estadísticas acumuladas de cada jugador por competición y temporada.
create table if not exists public.player_season_stats (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.competitions(slug) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  season integer not null,
  appearances integer not null default 0,
  lineups integer not null default 0,
  minutes integer not null default 0,
  rating numeric(5,3),
  goals integer not null default 0,
  assists integer not null default 0,
  yellow_cards integer not null default 0,
  red_cards integer not null default 0,
  raw_stats jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(competition_slug, player_id, season)
);

create table if not exists public.fantasy_teams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  competition_slug text not null references public.competitions(slug),
  team_name text not null default 'Mi equipo',
  budget numeric(10,2) not null default 100.00 check (budget >= 0),
  total_points numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique(user_id, competition_slug),
  unique(id, competition_slug)
);

create table if not exists public.team_players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.fantasy_teams(id) on delete cascade,
  player_id uuid not null references public.players(id),
  purchase_price numeric(10,2) not null check (purchase_price >= 0),
  joined_at timestamptz not null default now(),
  unique(team_id, player_id)
);

-- Mercado común: un jugador listado solo puede ser fichado una vez por competición.
create table if not exists public.market_listings (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.competitions(slug),
  player_id uuid not null references public.players(id),
  listed_price numeric(10,2) not null check (listed_price > 0),
  market_day date not null default (now() at time zone 'utc')::date,
  status text not null default 'available' check (status in ('available','sold','expired')),
  sold_to_team_id uuid references public.fantasy_teams(id),
  created_at timestamptz not null default now(),
  unique(competition_slug, market_day, player_id)
);
create index if not exists market_listings_day_idx on public.market_listings(competition_slug, market_day, status);

create table if not exists public.market_transactions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.market_listings(id),
  team_id uuid not null references public.fantasy_teams(id),
  player_id uuid not null references public.players(id),
  amount numeric(10,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.fantasy_leagues (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.competitions(slug),
  name text not null,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
  owner_id uuid not null references auth.users(id) on delete cascade,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.league_members (
  league_id uuid not null references public.fantasy_leagues(id) on delete cascade,
  team_id uuid not null references public.fantasy_teams(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(league_id,team_id)
);

create table if not exists public.player_match_points (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.competitions(slug),
  player_id uuid not null references public.players(id),
  match_provider_id text not null,
  round_label text,
  points numeric(8,2) not null default 0,
  breakdown jsonb not null default '{}'::jsonb,
  is_final boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(competition_slug, player_id, match_provider_id)
);

create table if not exists public.fantasy_rounds (
  id uuid primary key default gen_random_uuid(),
  competition_slug text not null references public.competitions(slug),
  round_label text not null,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'upcoming' check(status in ('upcoming','live','finished')),
  unique(competition_slug,round_label)
);

-- Perfil automático al registrarse. El usuario podrá cambiar su nombre después.
create or replace function public.handle_new_fantasy_user()
returns trigger language plpgsql security definer set search_path=public
as $$
declare chosen_name text;
begin
  chosen_name := coalesce(nullif(new.raw_user_meta_data->>'username',''), 'manager') || '_' || left(new.id::text,6);
  insert into public.profiles(id,username) values(new.id,chosen_name)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_fantasy_user_created on auth.users;
create trigger on_fantasy_user_created
after insert on auth.users
for each row execute procedure public.handle_new_fantasy_user();

-- Compra inmediata de una oferta del mercado común, protegida contra compras simultáneas.
create or replace function public.buy_market_player(p_team_id uuid, p_listing_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare t public.fantasy_teams%rowtype;
l public.market_listings%rowtype;
current_count integer;
begin
  select * into t from public.fantasy_teams
   where id=p_team_id and user_id=auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  select * into l from public.market_listings
   where id=p_listing_id and competition_slug=t.competition_slug
   for update;
  if not found or l.status <> 'available' then raise exception 'Este jugador ya no está disponible'; end if;

  select count(*) into current_count from public.team_players where team_id=t.id;
  if current_count >= 11 then raise exception 'Tu plantilla ya tiene 11 jugadores'; end if;
  if t.budget < l.listed_price then raise exception 'No tienes presupuesto suficiente'; end if;
  if exists(select 1 from public.team_players where team_id=t.id and player_id=l.player_id) then
    raise exception 'Ya tienes este jugador';
  end if;

  update public.fantasy_teams set budget=budget-l.listed_price where id=t.id;
  insert into public.team_players(team_id,player_id,purchase_price)
    values(t.id,l.player_id,l.listed_price);
  update public.market_listings set status='sold',sold_to_team_id=t.id where id=l.id;
  insert into public.market_transactions(listing_id,team_id,player_id,amount)
    values(l.id,t.id,l.player_id,l.listed_price);

  return jsonb_build_object('success',true,'player_id',l.player_id,'price',l.listed_price);
end;
$$;

alter table public.profiles enable row level security;
alter table public.competitions enable row level security;
alter table public.players enable row level security;
alter table public.competition_players enable row level security;
alter table public.player_season_stats enable row level security;
alter table public.fantasy_teams enable row level security;
alter table public.team_players enable row level security;
alter table public.market_listings enable row level security;
alter table public.market_transactions enable row level security;
alter table public.fantasy_leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.player_match_points enable row level security;
alter table public.fantasy_rounds enable row level security;

-- Datos deportivos y mercado visibles para todos; escritura solo desde procesos confiables.
create policy "public read competitions" on public.competitions for select using (true);
create policy "public read players" on public.players for select using (true);
create policy "public read competition players" on public.competition_players for select using (true);
create policy "public read player season stats" on public.player_season_stats for select using (true);
create policy "public read market" on public.market_listings for select using (true);
create policy "public read player points" on public.player_match_points for select using (true);
create policy "public read rounds" on public.fantasy_rounds for select using (true);

create policy "read profiles" on public.profiles for select using (true);
create policy "update own profile" on public.profiles for update to authenticated
using ((select auth.uid())=id) with check ((select auth.uid())=id);

create policy "read own teams" on public.fantasy_teams for select to authenticated
using ((select auth.uid())=user_id);
create policy "create own teams" on public.fantasy_teams for insert to authenticated
with check ((select auth.uid())=user_id and budget=100.00 and total_points=0);
create policy "update own teams" on public.fantasy_teams for update to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create policy "read own team players" on public.team_players for select to authenticated using (
  exists(select 1 from public.fantasy_teams t where t.id=team_id and t.user_id=(select auth.uid()))
);
create policy "read own transactions" on public.market_transactions for select to authenticated using (
  exists(select 1 from public.fantasy_teams t where t.id=team_id and t.user_id=(select auth.uid()))
);

-- Helper privado para comprobar pertenencia sin provocar recursión entre políticas RLS.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.can_read_league(p_league_id uuid)
returns boolean language sql stable security definer set search_path=''
as $
  select exists (
    select 1 from public.fantasy_leagues fl
    where fl.id=p_league_id and (
      fl.is_public
      or fl.owner_id=(select auth.uid())
      or exists (
        select 1 from public.league_members lm
        join public.fantasy_teams t on t.id=lm.team_id
        where lm.league_id=fl.id and t.user_id=(select auth.uid())
      )
    )
  );
$;
revoke all on function private.can_read_league(uuid) from public, anon;
grant execute on function private.can_read_league(uuid) to authenticated;

create policy "read public or joined leagues" on public.fantasy_leagues for select to authenticated
using ((select private.can_read_league(id)));
create policy "create leagues" on public.fantasy_leagues for insert to authenticated
with check ((select auth.uid())=owner_id);
create policy "read league membership" on public.league_members for select to authenticated
using ((select private.can_read_league(league_id)));

grant execute on function public.buy_market_player(uuid,uuid) to authenticated;

-- Endurecer permisos: el presupuesto y los puntos solo los modifica el backend.
revoke update on public.fantasy_teams from authenticated;
grant update(team_name) on public.fantasy_teams to authenticated;
drop policy if exists "create own teams" on public.fantasy_teams;
create policy "create own teams" on public.fantasy_teams for insert to authenticated with check (
  (select auth.uid())=user_id and budget=100.00 and total_points=0
);

-- Unirse a una liga mediante invitación; comprueba que el equipo pertenece al usuario
-- y que compite en la misma competición.
create or replace function public.join_fantasy_league(p_invite_code text,p_team_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare t public.fantasy_teams%rowtype;
l public.fantasy_leagues%rowtype;
begin
  select * into t from public.fantasy_teams
   where id=p_team_id and user_id=auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;

  select * into l from public.fantasy_leagues
   where invite_code=upper(trim(p_invite_code));
  if not found then raise exception 'Código de invitación no válido'; end if;
  if l.competition_slug<>t.competition_slug then
    raise exception 'El equipo pertenece a otra competición';
  end if;

  insert into public.league_members(league_id,team_id)
  values(l.id,t.id) on conflict do nothing;
  return jsonb_build_object('success',true,'league_id',l.id,'league_name',l.name);
end;
$$;
grant execute on function public.join_fantasy_league(text,uuid) to authenticated;

-- Clasificación mediante RPC: solo devuelve datos de ligas públicas o a las que pertenece el usuario.
create or replace function public.get_fantasy_league_standings(p_league_id uuid)
returns table(team_id uuid, team_name text, total_points numeric, competition_slug text)
language plpgsql security definer set search_path=public
as $func$
begin
  if not exists (
    select 1 from public.fantasy_leagues fl
    where fl.id=p_league_id and (
      fl.is_public or fl.owner_id=auth.uid() or exists (
        select 1 from public.league_members lm
        join public.fantasy_teams own_team on own_team.id=lm.team_id
        where lm.league_id=fl.id and own_team.user_id=auth.uid()
      )
    )
  ) then
    raise exception 'No tienes acceso a esta liga';
  end if;
  return query
    select t.id,t.team_name,t.total_points,l.competition_slug
    from public.league_members lm
    join public.fantasy_teams t on t.id=lm.team_id
    join public.fantasy_leagues l on l.id=lm.league_id
    where lm.league_id=p_league_id
    order by t.total_points desc, t.team_name asc;
end;
$func$;
revoke all on function public.get_fantasy_league_standings(uuid) from public, anon;
grant execute on function public.get_fantasy_league_standings(uuid) to authenticated;

create or replace function public.create_fantasy_league(p_team_id uuid,p_name text,p_is_public boolean default false)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare t public.fantasy_teams%rowtype;
new_league public.fantasy_leagues%rowtype;
begin
  select * into t from public.fantasy_teams
   where id=p_team_id and user_id=auth.uid();
  if not found then raise exception 'Ese equipo no es tuyo'; end if;
  if length(trim(coalesce(p_name,''))) < 3 then raise exception 'El nombre debe tener al menos 3 caracteres'; end if;

  insert into public.fantasy_leagues(competition_slug,name,owner_id,is_public)
  values(t.competition_slug,trim(p_name),auth.uid(),coalesce(p_is_public,false))
  returning * into new_league;
  insert into public.league_members(league_id,team_id)
  values(new_league.id,t.id);
  return jsonb_build_object(
    'success',true,'league_id',new_league.id,
    'invite_code',new_league.invite_code,'name',new_league.name
  );
end;
$$;
grant execute on function public.create_fantasy_league(uuid,text,boolean) to authenticated;

create or replace function public.sell_fantasy_player(p_team_id uuid,p_player_id uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare t public.fantasy_teams%rowtype;
owned public.team_players%rowtype;
begin
  select * into t from public.fantasy_teams
   where id=p_team_id and user_id=auth.uid()
   for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;

  select * into owned from public.team_players
   where team_id=t.id and player_id=p_player_id
   for update;
  if not found then raise exception 'Ese jugador no pertenece a tu equipo'; end if;

  delete from public.team_players where id=owned.id;
  update public.fantasy_teams set budget=budget+owned.purchase_price where id=t.id;
  return jsonb_build_object('success',true,'refund',owned.purchase_price);
end;
$$;
grant execute on function public.sell_fantasy_player(uuid,uuid) to authenticated;


-- Endurecer funciones SECURITY DEFINER: sin ejecución anónima y search_path vacío.
revoke all on function public.handle_new_fantasy_user() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
revoke all on function public.buy_market_player(uuid,uuid) from public, anon;
revoke all on function public.join_fantasy_league(text,uuid) from public, anon;
revoke all on function public.create_fantasy_league(uuid,text,boolean) from public, anon;
revoke all on function public.sell_fantasy_player(uuid,uuid) from public, anon;
revoke all on function public.get_fantasy_league_standings(uuid) from public, anon;
grant execute on function public.buy_market_player(uuid,uuid) to authenticated;
grant execute on function public.join_fantasy_league(text,uuid) to authenticated;
grant execute on function public.create_fantasy_league(uuid,text,boolean) to authenticated;
grant execute on function public.sell_fantasy_player(uuid,uuid) to authenticated;
grant execute on function public.get_fantasy_league_standings(uuid) to authenticated;
alter function public.handle_new_fantasy_user() set search_path = '';
alter function public.rls_auto_enable() set search_path = '';
alter function public.buy_market_player(uuid,uuid) set search_path = '';
alter function public.join_fantasy_league(text,uuid) set search_path = '';
alter function public.create_fantasy_league(uuid,text,boolean) set search_path = '';
alter function public.sell_fantasy_player(uuid,uuid) set search_path = '';
alter function public.get_fantasy_league_standings(uuid) set search_path = '';


-- Liga Global: una liga pública compartida por todos los managers de cada competición.
create unique index if not exists fantasy_leagues_one_public_per_competition_idx
on public.fantasy_leagues (competition_slug)
where is_public = true;

create or replace function public.join_public_fantasy_league(p_team_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  t public.fantasy_teams%rowtype;
  l public.fantasy_leagues%rowtype;
  league_label text;
begin
  select * into t
  from public.fantasy_teams
  where id = p_team_id and user_id = auth.uid();

  if not found then
    raise exception 'Ese equipo no es tuyo';
  end if;

  league_label := case t.competition_slug
    when 'laliga' then 'LaLiga'
    when 'premier' then 'Premier League'
    when 'champions' then 'Champions League'
    else null
  end;

  if league_label is null then
    raise exception 'Competición no válida';
  end if;

  insert into public.fantasy_leagues(competition_slug, name, owner_id, is_public)
  values(t.competition_slug, 'Liga Global Pelota Caliente · ' || league_label, auth.uid(), true)
  on conflict (competition_slug) where is_public = true do nothing;

  select * into l
  from public.fantasy_leagues
  where competition_slug = t.competition_slug and is_public = true
  limit 1;

  if not found then
    raise exception 'No se ha podido preparar la liga global';
  end if;

  insert into public.league_members(league_id, team_id)
  values(l.id, t.id)
  on conflict do nothing;

  return jsonb_build_object(
    'success', true,
    'league_id', l.id,
    'league_name', l.name,
    'competition_slug', l.competition_slug
  );
end;
$function$;

revoke all on function public.join_public_fantasy_league(uuid) from public, anon;
grant execute on function public.join_public_fantasy_league(uuid) to authenticated;
