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
