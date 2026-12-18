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

-- Pelota Caliente · Modo Carrera · núcleo de datos v1
-- Catálogo de referencia separado de cada partida. No insertar plantillas ni medias no verificadas.

create table if not exists public.career_competitions (
 slug text primary key, name text not null, country_code text, tier smallint,
 competition_type text not null default 'league' check (competition_type in ('league','cup','continental')),
 active boolean not null default true, provider text, provider_competition_id text
);
create table if not exists public.career_clubs (
 id uuid primary key default gen_random_uuid(), provider text not null, provider_club_id text not null,
 name text not null, short_name text, country_code text, logo_url text, stadium text, founded smallint,
 active boolean not null default true, source_updated_at timestamptz, unique(provider,provider_club_id)
);
create table if not exists public.career_club_competitions (
 club_id uuid not null references public.career_clubs(id) on delete cascade,
 competition_slug text not null references public.career_competitions(slug) on delete cascade,
 season text not null, group_name text, primary key(club_id,competition_slug,season)
);
create table if not exists public.career_players (
 id uuid primary key default gen_random_uuid(), provider text not null, provider_player_id text not null,
 name text not null, birth_date date, nationality text,
 position text check(position in ('POR','DFC','LI','LD','MCD','MC','MCO','MI','MD','EI','ED','DC')),
 secondary_positions text[] not null default '{}', preferred_foot text check(preferred_foot in ('left','right','both')),
 height_cm smallint, photo_url text, photo_source text, photo_license text, photo_rights_status text not null default 'unknown' check(photo_rights_status in ('unknown','pending','licensed','permission','public_domain')), current_club_id uuid references public.career_clubs(id) on delete set null,
 active boolean not null default true, metadata jsonb not null default '{}'::jsonb, source_updated_at timestamptz,
 unique(provider,provider_player_id)
);
create table if not exists public.career_player_ratings (
 id uuid primary key default gen_random_uuid(), player_id uuid not null references public.career_players(id) on delete cascade,
 game_edition text not null, source_name text not null, source_url text, observed_at date not null default current_date,
 overall smallint not null check(overall between 1 and 99), potential smallint check(potential between 1 and 99),
 pace smallint check(pace between 1 and 99), shooting smallint check(shooting between 1 and 99),
 passing smallint check(passing between 1 and 99), dribbling smallint check(dribbling between 1 and 99),
 defending smallint check(defending between 1 and 99), physicality smallint check(physicality between 1 and 99),
 goalkeeping smallint check(goalkeeping between 1 and 99), attributes jsonb not null default '{}'::jsonb,
 is_verified boolean not null default false, rights_status text not null default 'pending' check(rights_status in ('pending','licensed','permission','public_domain','restricted')), unique(player_id,game_edition,source_name)
);
create table if not exists public.career_saves (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 save_name text not null check(char_length(trim(save_name)) between 2 and 48),
 mode text not null check(mode in ('manager','player')), start_season text not null, current_season text not null,
 game_date date not null, status text not null default 'active' check(status in ('active','archived')),
 difficulty text not null default 'normal' check(difficulty in ('easy','normal','hard')),
 settings jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.career_save_clubs (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 source_club_id uuid references public.career_clubs(id) on delete set null,
 competition_slug text not null references public.career_competitions(slug),
 club_name text not null, short_name text, logo_url text,
 budget numeric(14,2) not null default 0 check(budget>=0), wage_budget numeric(14,2) not null default 0 check(wage_budget>=0),
 reputation smallint not null default 1 check(reputation between 1 and 100),
 points integer not null default 0, played integer not null default 0, wins integer not null default 0,
 draws integer not null default 0, losses integer not null default 0, goals_for integer not null default 0,
 goals_against integer not null default 0, created_at timestamptz not null default now(),
 unique(save_id,id), unique(save_id,source_club_id,competition_slug)
);
create table if not exists public.career_save_players (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 source_player_id uuid references public.career_players(id) on delete set null,
 club_id uuid references public.career_save_clubs(id) on delete set null,
 player_name text not null, birth_date date, nationality text,
 position text not null check(position in ('POR','DFC','LI','LD','MCD','MC','MCO','MI','MD','EI','ED','DC')),
 secondary_positions text[] not null default '{}', photo_url text, age smallint not null check(age between 14 and 60),
 base_overall smallint check(base_overall between 1 and 99), current_overall smallint not null check(current_overall between 1 and 99),
 potential smallint check(potential between 1 and 99), pace smallint check(pace between 1 and 99),
 shooting smallint check(shooting between 1 and 99), passing smallint check(passing between 1 and 99),
 dribbling smallint check(dribbling between 1 and 99), defending smallint check(defending between 1 and 99),
 physicality smallint check(physicality between 1 and 99), goalkeeping smallint check(goalkeeping between 1 and 99),
 market_value numeric(14,2) not null default 0 check(market_value>=0), weekly_wage numeric(12,2) not null default 0 check(weekly_wage>=0),
 contract_until date, morale smallint not null default 75 check(morale between 0 and 100),
 fitness smallint not null default 100 check(fitness between 0 and 100),
 injury_status text not null default 'fit' check(injury_status in ('fit','injured','suspended')),
 is_user_created boolean not null default false, development jsonb not null default '{}'::jsonb, unique(save_id,id)
);
create table if not exists public.career_save_fixtures (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 competition_slug text not null references public.career_competitions(slug), season text not null, round_label text,
 kickoff_at timestamptz not null, home_club_id uuid not null references public.career_save_clubs(id),
 away_club_id uuid not null references public.career_save_clubs(id),
 status text not null default 'scheduled' check(status in ('scheduled','live','finished','postponed','cancelled')),
 home_score smallint, away_score smallint, match_state jsonb not null default '{}'::jsonb, engine_version text,
 created_at timestamptz not null default now(), unique(save_id,id), check(home_club_id<>away_club_id)
);
create table if not exists public.career_save_tactics (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 club_id uuid not null references public.career_save_clubs(id) on delete cascade,
 tactic_name text not null default 'Táctica principal', formation text not null default '4-3-3',
 mentality text not null default 'balanced', build_up text not null default 'balanced',
 pressing text not null default 'medium', defensive_line text not null default 'standard',
 lineup jsonb not null default '{}'::jsonb, instructions jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now(), unique(save_id,club_id,tactic_name)
);
create table if not exists public.career_save_transfer_offers (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 player_id uuid not null references public.career_save_players(id) on delete cascade,
 selling_club_id uuid references public.career_save_clubs(id) on delete set null,
 buying_club_id uuid references public.career_save_clubs(id) on delete set null,
 offer_type text not null default 'transfer' check(offer_type in ('transfer','loan','free_agent')),
 fee numeric(14,2) not null default 0 check(fee>=0), weekly_wage numeric(12,2) not null default 0 check(weekly_wage>=0),
 contract_years smallint check(contract_years between 1 and 6),
 status text not null default 'pending' check(status in ('pending','accepted','rejected','withdrawn','expired')),
 expires_at timestamptz, terms jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.career_save_match_events (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 fixture_id uuid not null references public.career_save_fixtures(id) on delete cascade,
 minute smallint not null check(minute between 0 and 130), stoppage_minute smallint not null default 0,
 event_type text not null check(event_type in ('goal','own_goal','yellow_card','red_card','substitution','injury','penalty','chance','save','half_time','full_time','tactical')),
 club_id uuid references public.career_save_clubs(id) on delete set null,
 player_id uuid references public.career_save_players(id) on delete set null,
 secondary_player_id uuid references public.career_save_players(id) on delete set null,
 details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.career_save_match_decisions (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 fixture_id uuid not null references public.career_save_fixtures(id) on delete cascade,
 minute smallint not null check(minute between 0 and 130),
 decision_type text not null check(decision_type in ('mentality','formation','pressing','substitution','instruction','other')),
 prompt text not null, options jsonb not null default '[]'::jsonb, selected_option text,
 applied_effects jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.career_save_season_history (
 id uuid primary key default gen_random_uuid(), save_id uuid not null references public.career_saves(id) on delete cascade,
 season text not null, competition_slug text not null references public.career_competitions(slug),
 club_id uuid references public.career_save_clubs(id) on delete set null,
 final_position smallint, points integer, honours jsonb not null default '[]'::jsonb,
 player_summary jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
 unique(save_id,season,competition_slug,club_id)
);

-- Integridad entre objetos: un partido, futbolista, club u oferta no puede cruzar partidas.
alter table public.career_save_players drop constraint if exists career_save_players_save_club_fkey;
alter table public.career_save_players add constraint career_save_players_save_club_fkey foreign key(save_id,club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_fixtures drop constraint if exists career_save_fixtures_home_club_fkey;
alter table public.career_save_fixtures add constraint career_save_fixtures_home_club_fkey foreign key(save_id,home_club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_fixtures drop constraint if exists career_save_fixtures_away_club_fkey;
alter table public.career_save_fixtures add constraint career_save_fixtures_away_club_fkey foreign key(save_id,away_club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_tactics drop constraint if exists career_save_tactics_save_club_fkey;
alter table public.career_save_tactics add constraint career_save_tactics_save_club_fkey foreign key(save_id,club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_transfer_offers drop constraint if exists career_save_transfers_save_player_fkey;
alter table public.career_save_transfer_offers add constraint career_save_transfers_save_player_fkey foreign key(save_id,player_id) references public.career_save_players(save_id,id);
alter table public.career_save_transfer_offers drop constraint if exists career_save_transfers_selling_club_fkey;
alter table public.career_save_transfer_offers add constraint career_save_transfers_selling_club_fkey foreign key(save_id,selling_club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_transfer_offers drop constraint if exists career_save_transfers_buying_club_fkey;
alter table public.career_save_transfer_offers add constraint career_save_transfers_buying_club_fkey foreign key(save_id,buying_club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_match_events drop constraint if exists career_save_events_save_fixture_fkey;
alter table public.career_save_match_events add constraint career_save_events_save_fixture_fkey foreign key(save_id,fixture_id) references public.career_save_fixtures(save_id,id);
alter table public.career_save_match_events drop constraint if exists career_save_events_save_club_fkey;
alter table public.career_save_match_events add constraint career_save_events_save_club_fkey foreign key(save_id,club_id) references public.career_save_clubs(save_id,id);
alter table public.career_save_match_events drop constraint if exists career_save_events_save_player_fkey;
alter table public.career_save_match_events add constraint career_save_events_save_player_fkey foreign key(save_id,player_id) references public.career_save_players(save_id,id);
alter table public.career_save_match_events drop constraint if exists career_save_events_save_secondary_player_fkey;
alter table public.career_save_match_events add constraint career_save_events_save_secondary_player_fkey foreign key(save_id,secondary_player_id) references public.career_save_players(save_id,id);
alter table public.career_save_match_decisions drop constraint if exists career_save_decisions_save_fixture_fkey;
alter table public.career_save_match_decisions add constraint career_save_decisions_save_fixture_fkey foreign key(save_id,fixture_id) references public.career_save_fixtures(save_id,id);
alter table public.career_save_season_history drop constraint if exists career_save_history_save_club_fkey;
alter table public.career_save_season_history add constraint career_save_history_save_club_fkey foreign key(save_id,club_id) references public.career_save_clubs(save_id,id);

create index if not exists career_clubs_name_idx on public.career_clubs(name);
create index if not exists career_club_competitions_season_idx on public.career_club_competitions(competition_slug,season);
create index if not exists career_players_name_idx on public.career_players using gin(to_tsvector('simple',name));
create index if not exists career_player_ratings_edition_idx on public.career_player_ratings(game_edition,overall desc);
create index if not exists career_saves_user_updated_idx on public.career_saves(user_id,updated_at desc);
create index if not exists career_save_clubs_competition_idx on public.career_save_clubs(save_id,competition_slug);
create index if not exists career_save_players_club_idx on public.career_save_players(save_id,club_id);
create index if not exists career_save_players_overall_idx on public.career_save_players(save_id,current_overall desc);
create index if not exists career_save_fixtures_calendar_idx on public.career_save_fixtures(save_id,kickoff_at);
create index if not exists career_save_events_fixture_idx on public.career_save_match_events(save_id,fixture_id,minute);
create index if not exists career_save_decisions_fixture_idx on public.career_save_match_decisions(save_id,fixture_id,minute);
create index if not exists career_save_transfers_idx on public.career_save_transfer_offers(save_id,status,created_at desc);

do $$
declare t text;
begin
 foreach t in array array['career_competitions','career_clubs','career_club_competitions','career_players','career_player_ratings','career_saves','career_save_clubs','career_save_players','career_save_fixtures','career_save_tactics','career_save_transfer_offers','career_save_match_events','career_save_match_decisions','career_save_season_history'] loop
  execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;

drop policy if exists "career competitions read" on public.career_competitions;
create policy "career competitions read" on public.career_competitions for select to authenticated using(true);
drop policy if exists "career clubs read" on public.career_clubs;
create policy "career clubs read" on public.career_clubs for select to authenticated using(true);
drop policy if exists "career club competitions read" on public.career_club_competitions;
create policy "career club competitions read" on public.career_club_competitions for select to authenticated using(true);
drop policy if exists "career players read" on public.career_players;
create policy "career players read" on public.career_players for select to authenticated using(true);
drop policy if exists "career player ratings read" on public.career_player_ratings;
create policy "career player ratings read" on public.career_player_ratings for select to authenticated using(true);

drop policy if exists "career saves read own" on public.career_saves;
create policy "career saves read own" on public.career_saves for select to authenticated using((select auth.uid())=user_id);
drop policy if exists "career saves insert own" on public.career_saves;
create policy "career saves insert own" on public.career_saves for insert to authenticated with check((select auth.uid())=user_id);
drop policy if exists "career saves update own" on public.career_saves;
create policy "career saves update own" on public.career_saves for update to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
drop policy if exists "career saves delete own" on public.career_saves;
create policy "career saves delete own" on public.career_saves for delete to authenticated using((select auth.uid())=user_id);

do $career_policy$
declare r record;
begin
 for r in select * from (values
  ('career_save_clubs','career save clubs own'),
  ('career_save_players','career save players own'),
  ('career_save_fixtures','career save fixtures own'),
  ('career_save_tactics','career save tactics own'),
  ('career_save_transfer_offers','career save transfers own'),
  ('career_save_match_events','career save events own'),
  ('career_save_match_decisions','career save decisions own'),
  ('career_save_season_history','career save history own')
 ) as policies(table_name,policy_name) loop
  execute format('drop policy if exists %I on public.%I',r.policy_name,r.table_name);
  execute format('create policy %I on public.%I for all to authenticated using (exists(select 1 from public.career_saves s where s.id=save_id and s.user_id=(select auth.uid()))) with check (exists(select 1 from public.career_saves s where s.id=save_id and s.user_id=(select auth.uid())))',r.policy_name,r.table_name);
 end loop;
end $career_policy$;

grant select on public.career_competitions,public.career_clubs,public.career_club_competitions,public.career_players,public.career_player_ratings to authenticated;
grant select,insert,update,delete on public.career_saves,public.career_save_clubs,public.career_save_players,public.career_save_fixtures,public.career_save_tactics,public.career_save_transfer_offers,public.career_save_match_events,public.career_save_match_decisions,public.career_save_season_history to authenticated;

-- Modo Carrera: relaciones de futbolistas por competición y trazabilidad de escudos.
alter table public.career_clubs
  add column if not exists logo_source text,
  add column if not exists logo_rights_status text not null default 'unknown'
    check (logo_rights_status in ('unknown','pending','licensed','permission','public_domain'));

create table if not exists public.career_player_competitions (
  player_id uuid not null references public.career_players(id) on delete cascade,
  competition_slug text not null references public.career_competitions(slug) on delete cascade,
  season text not null,
  primary key(player_id,competition_slug,season)
);
alter table public.career_player_competitions enable row level security;
drop policy if exists "career player competitions read" on public.career_player_competitions;
create policy "career player competitions read"
  on public.career_player_competitions for select to authenticated using(true);
grant select on public.career_player_competitions to authenticated;

-- El catálogo puede carecer de edad o media verificada; no rellenar esos datos con valores ficticios.
alter table public.career_save_players alter column age drop not null;
alter table public.career_save_players alter column current_overall drop not null;

-- Algunas alineaciones no identifican la posición de los suplentes; conservar el dato desconocido.
alter table public.career_save_players alter column position drop not null;

-- Estadísticas reales agregadas por jugador, competición y temporada desde PitchAPI.
create table if not exists public.career_player_season_stats (
  player_id uuid not null references public.career_players(id) on delete cascade,
  competition_slug text not null references public.career_competitions(slug) on delete cascade,
  season text not null,
  appearances integer not null default 0 check (appearances >= 0),
  minutes integer not null default 0 check (minutes >= 0),
  goals integer not null default 0 check (goals >= 0),
  assists integer not null default 0 check (assists >= 0),
  expected_goals numeric(10,3),
  expected_assists numeric(10,3),
  average_rating numeric(5,2),
  raw_totals jsonb not null default '{}'::jsonb,
  source text not null default 'PitchAPI',
  source_updated_at timestamptz not null default now(),
  primary key (player_id, competition_slug, season)
);
create index if not exists career_player_season_stats_comp_idx
  on public.career_player_season_stats(competition_slug, season, goals desc);
alter table public.career_player_season_stats enable row level security;
drop policy if exists "career player season stats read" on public.career_player_season_stats;
create policy "career player season stats read"
  on public.career_player_season_stats for select to authenticated using (true);
grant select on public.career_player_season_stats to authenticated;

alter table public.career_save_clubs add column if not exists group_name text;

-- Incorporación del motor de alineaciones persistentes y puntuación Fantasy.
-- Pelota Caliente Fantasy: alineaciones persistentes y cálculo autoritativo de puntos.
create table if not exists public.fantasy_team_settings (
  team_id uuid primary key references public.fantasy_teams(id) on delete cascade,
  formation text not null default '4-4-2'
    check (formation in ('4-4-2','4-3-3','3-5-2','5-3-2','4-2-3-1')),
  lineup_assignments jsonb not null default '{}'::jsonb
    check (jsonb_typeof(lineup_assignments) = 'object'),
  captain_player_id uuid references public.players(id) on delete set null,
  tactic_style text not null default 'balanced'
    check (tactic_style in ('balanced','possession','counter','pressing','lowblock')),
  tactic_intensity text not null default 'normal'
    check (tactic_intensity in ('calm','normal','high')),
  updated_at timestamptz not null default now()
);

alter table public.fantasy_team_settings enable row level security;
drop policy if exists "Managers read own fantasy settings" on public.fantasy_team_settings;
drop policy if exists "Managers insert own fantasy settings" on public.fantasy_team_settings;
drop policy if exists "Managers update own fantasy settings" on public.fantasy_team_settings;
create policy "Managers read own fantasy settings"
  on public.fantasy_team_settings for select to authenticated
  using (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
create policy "Managers insert own fantasy settings"
  on public.fantasy_team_settings for insert to authenticated
  with check (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
create policy "Managers update own fantasy settings"
  on public.fantasy_team_settings for update to authenticated
  using (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.fantasy_teams t
    where t.id = team_id and t.user_id = (select auth.uid())
  ));
grant select, insert, update on public.fantasy_team_settings to authenticated;
revoke all on public.fantasy_team_settings from anon;

create or replace function public.recalculate_fantasy_points(
  p_competition_slug text default null,
  p_team_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $function$
  update public.fantasy_teams t
  set total_points = coalesce((
    select sum(round(
      pmp.points
      * case when s.captain_player_id = tp.player_id then 1.5 else 1.0 end
      * case
          when s.tactic_style = 'possession' and p.position = 'MED' then 1.05
          when s.tactic_style = 'counter' and p.position = 'DEL' then 1.05
          when s.tactic_style = 'pressing' and p.position in ('MED','DEL') then 1.03
          when s.tactic_style = 'lowblock' and p.position in ('POR','DEF') then 1.05
          else 1.0
        end
      * case s.tactic_intensity
          when 'high' then 1.02
          when 'calm' then 0.98
          else 1.0
        end
    , 2))
    from public.team_players tp
    join public.players p on p.id = tp.player_id
    join public.player_match_points pmp
      on pmp.player_id = tp.player_id
     and pmp.competition_slug = t.competition_slug
     and pmp.is_final = true
    left join public.fantasy_team_settings s on s.team_id = t.id
    where tp.team_id = t.id
      and exists (
        select 1
        from jsonb_each_text(coalesce(s.lineup_assignments, '{}'::jsonb)) as slot(slot_key, player_id)
        where slot.player_id = tp.player_id::text
      )
  ), 0)
  where (p_competition_slug is null or t.competition_slug = p_competition_slug)
    and (p_team_id is null or t.id = p_team_id);
$function$;

revoke all on function public.recalculate_fantasy_points(text, uuid) from public, anon, authenticated;
grant execute on function public.recalculate_fantasy_points(text, uuid) to service_role;

create or replace function public.recalculate_fantasy_points_on_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_team_id uuid;
begin
  if tg_op = 'DELETE' then
    target_team_id := old.team_id;
  else
    target_team_id := new.team_id;
  end if;
  perform public.recalculate_fantasy_points(null, target_team_id);
  return null;
end;
$function$;

revoke all on function public.recalculate_fantasy_points_on_team_change() from public, anon, authenticated;

drop trigger if exists fantasy_settings_recalculate_points on public.fantasy_team_settings;
create trigger fantasy_settings_recalculate_points
after insert or update or delete on public.fantasy_team_settings
for each row execute function public.recalculate_fantasy_points_on_team_change();

drop trigger if exists fantasy_roster_recalculate_points on public.team_players;
create trigger fantasy_roster_recalculate_points
after insert or update or delete on public.team_players
for each row execute function public.recalculate_fantasy_points_on_team_change();

comment on table public.fantasy_team_settings is
  'Alineación, capitán y plan táctico persistentes por equipo y competición.';
comment on function public.recalculate_fantasy_points(text, uuid) is
  'Recalcula puntos oficiales del equipo usando partidos finalizados, once titular, capitán y bonus táctico.';


-- Recalcular también cuando el proveedor inserta, corrige o elimina puntos.
-- Los triggers son por sentencia y usan transition tables para recalcular cada
-- equipo afectado una sola vez por operación masiva.
create or replace function public.recalculate_fantasy_points_after_points_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from new_rows n
    join public.team_players tp on tp.player_id = n.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = n.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from (
      select player_id, competition_slug from old_rows
      union
      select player_id, competition_slug from new_rows
    ) changed
    join public.team_players tp on tp.player_id = changed.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = changed.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from old_rows o
    join public.team_players tp on tp.player_id = o.player_id
    join public.fantasy_teams t
      on t.id = tp.team_id
     and t.competition_slug = o.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

revoke all on function public.recalculate_fantasy_points_after_points_insert() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_update() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_delete() from public, anon, authenticated;

drop trigger if exists fantasy_points_recalculate_after_insert on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_update on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_delete on public.player_match_points;

create trigger fantasy_points_recalculate_after_insert
after insert on public.player_match_points
referencing new table as new_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_insert();

create trigger fantasy_points_recalculate_after_update
after update on public.player_match_points
referencing old table as old_rows new table as new_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_update();

create trigger fantasy_points_recalculate_after_delete
after delete on public.player_match_points
referencing old table as old_rows
for each statement
execute function public.recalculate_fantasy_points_after_points_delete();


-- Recalcular también cuando el proveedor inserta, corrige o elimina puntos.
-- Los triggers son por sentencia y usan transition tables para recalcular cada
-- equipo afectado una sola vez por operación masiva.
create or replace function public.recalculate_fantasy_points_after_points_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from new_rows n
    join public.team_players tp on tp.player_id = n.player_id
    join public.fantasy_teams t on t.id = tp.team_id and t.competition_slug = n.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from (
      select player_id, competition_slug from old_rows
      union
      select player_id, competition_slug from new_rows
    ) changed
    join public.team_players tp on tp.player_id = changed.player_id
    join public.fantasy_teams t on t.id = tp.team_id and t.competition_slug = changed.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

create or replace function public.recalculate_fantasy_points_after_points_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  affected record;
begin
  for affected in
    select distinct t.id as team_id
    from old_rows o
    join public.team_players tp on tp.player_id = o.player_id
    join public.fantasy_teams t on t.id = tp.team_id and t.competition_slug = o.competition_slug
  loop
    perform public.recalculate_fantasy_points(null, affected.team_id);
  end loop;
  return null;
end;
$function$;

revoke all on function public.recalculate_fantasy_points_after_points_insert() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_update() from public, anon, authenticated;
revoke all on function public.recalculate_fantasy_points_after_points_delete() from public, anon, authenticated;

drop trigger if exists fantasy_points_recalculate_after_insert on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_update on public.player_match_points;
drop trigger if exists fantasy_points_recalculate_after_delete on public.player_match_points;

create trigger fantasy_points_recalculate_after_insert
after insert on public.player_match_points
referencing new table as new_rows
for each statement execute function public.recalculate_fantasy_points_after_points_insert();

create trigger fantasy_points_recalculate_after_update
after update on public.player_match_points
referencing old table as old_rows new table as new_rows
for each statement execute function public.recalculate_fantasy_points_after_points_update();

create trigger fantasy_points_recalculate_after_delete
after delete on public.player_match_points
referencing old table as old_rows
for each statement execute function public.recalculate_fantasy_points_after_points_delete();

 
create index if not exists team_players_player_id_idx
  on public.team_players(player_id);
create index if not exists league_members_team_id_idx
  on public.league_members(team_id);

 
-- Alinear los enfoques individuales del planificador con la validación del RPC.
create or replace function public.career_apply_weekly_training(
 p_save_id uuid,
 p_player_id uuid,
 p_week_start date,
 p_fitness smallint,
 p_focus text,
 p_progress_gain integer
)
returns boolean
language plpgsql
security invoker
set search_path=public
as $function$
declare
 v_development jsonb;
 v_save_owner uuid;
begin
 if auth.uid() is null then raise exception 'Se requiere una sesión autenticada'; end if;
 if p_fitness < 20 or p_fitness > 100 or p_progress_gain < 0 or p_progress_gain > 20 then
  raise exception 'Valores de entrenamiento no válidos';
 end if;
 if coalesce(p_focus,'') not in (
  'balanced','technical','physical','tactical','goalkeeping',
  'pace','strength','stamina','shooting','passing','dribbling','defending',
  'attacking','defensive'
 ) then
  raise exception 'Enfoque de entrenamiento no válido';
 end if;

 select user_id into v_save_owner from public.career_saves where id=p_save_id;
 if v_save_owner is distinct from auth.uid() then raise exception 'La partida no pertenece al usuario'; end if;

 select development into v_development
 from public.career_save_players
 where id=p_player_id and save_id=p_save_id
 for update;
 if not found then raise exception 'Jugador no encontrado en esta partida'; end if;

 v_development:=coalesce(v_development,'{}'::jsonb);
 if coalesce(v_development->'trainingWeeksApplied','[]'::jsonb) ? p_week_start::text then
  return false;
 end if;

 update public.career_save_players
 set fitness=p_fitness,
     development=jsonb_set(
       jsonb_set(
         jsonb_set(v_development,'{training_focus}',to_jsonb(p_focus),true),
         '{progress_points}',
         to_jsonb(greatest(0,coalesce((v_development->>'progress_points')::integer,0)+p_progress_gain)),
         true
       ),
       '{trainingWeeksApplied}',
       coalesce(v_development->'trainingWeeksApplied','[]'::jsonb) || to_jsonb(p_week_start::text),
       true
     )
 where id=p_player_id and save_id=p_save_id;

 return true;
end;
$function$;


-- Claves deterministas para reintentar el guardado de eventos y decisiones.
alter table public.career_save_match_events
  add column if not exists event_key text;
alter table public.career_save_match_decisions
  add column if not exists decision_key text;
create unique index if not exists career_save_match_events_fixture_event_key_uidx
  on public.career_save_match_events(fixture_id,event_key);
create unique index if not exists career_save_match_decisions_fixture_decision_key_uidx
  on public.career_save_match_decisions(fixture_id,decision_key);
