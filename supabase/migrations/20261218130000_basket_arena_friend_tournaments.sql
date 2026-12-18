-- Basket Arena: private four-player friend tournaments with real duel bracket progression
create table if not exists public.basketball_friend_tournaments (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 3 and 40),
 creator_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'lobby' check(status in ('lobby','semifinals','final','completed','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reward_coins integer not null default 100 check(reward_coins>=0)
);
create table if not exists public.basketball_friend_tournament_players (
 tournament_id uuid not null references public.basketball_friend_tournaments(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 seed smallint not null check(seed between 1 and 4),
 status text not null default 'invited' check(status in ('invited','accepted','declined','eliminated','champion')),
 joined_at timestamptz,
 primary key(tournament_id,user_id),
 unique(tournament_id,seed)
);
create table if not exists public.basketball_friend_tournament_matches (
 id uuid primary key default gen_random_uuid(),
 tournament_id uuid not null references public.basketball_friend_tournaments(id) on delete cascade,
 round text not null check(round in ('semifinal','final')),
 slot smallint not null check(slot between 1 and 2),
 player_one uuid not null references auth.users(id),
 player_two uuid not null references auth.users(id),
 challenge_id uuid references public.basketball_duel_challenges(id) on delete set null,
 duel_match_id uuid references public.basketball_duel_matches(id) on delete set null,
 winner_id uuid references auth.users(id),
 status text not null default 'waiting' check(status in ('waiting','challenge_sent','playing','completed')),
 created_at timestamptz not null default now(),
 unique(tournament_id,round,slot)
);
create index if not exists basketball_friend_tournaments_creator_idx on public.basketball_friend_tournaments(creator_id,created_at desc);
create index if not exists basketball_friend_tournament_players_user_idx on public.basketball_friend_tournament_players(user_id,status);
create index if not exists basketball_friend_tournament_matches_duel_idx on public.basketball_friend_tournament_matches(duel_match_id);
alter table public.basketball_friend_tournaments enable row level security;
alter table public.basketball_friend_tournament_players enable row level security;
alter table public.basketball_friend_tournament_matches enable row level security;
revoke all on public.basketball_friend_tournaments from anon,authenticated;
revoke all on public.basketball_friend_tournament_players from anon,authenticated;
revoke all on public.basketball_friend_tournament_matches from anon,authenticated;

CREATE OR REPLACE FUNCTION public.basketball_create_friend_tournament(p_name text, p_opponents text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_names text[]; v_ids uuid[]; v_i integer; v_target uuid;
begin
 if v_uid is null then raise exception 'Inicia sesión para organizar un torneo.'; end if;
 if nullif(btrim(p_name),'') is null or length(btrim(p_name)) not between 3 and 40 then raise exception 'El nombre debe tener entre 3 y 40 caracteres.'; end if;
 if coalesce(array_length(p_opponents,1),0)<>3 then raise exception 'Necesitas invitar exactamente a tres amigos.'; end if;
 v_names:=p_opponents;
 if exists(select 1 from unnest(v_names) n where nullif(btrim(n),'') is null) then raise exception 'Revisa los tres nombres de usuario.'; end if;
 if (select count(distinct lower(btrim(n))) from unnest(v_names) n)<>3 then raise exception 'No repitas jugadores.'; end if;
 for v_i in 1..3 loop
  select p.id into v_target from public.profiles p where lower(p.username)=lower(btrim(v_names[v_i])) limit 1;
  if v_target is null or v_target=v_uid then raise exception 'No se ha encontrado uno de los amigos invitados.'; end if;
  if not exists(select 1 from public.basketball_friends f where f.user_low=least(v_uid,v_target) and f.user_high=greatest(v_uid,v_target)) then raise exception 'Todos los invitados deben ser amigos tuyos.'; end if;
  v_ids:=array_append(v_ids,v_target);
 end loop;
 insert into public.basketball_friend_tournaments(name,creator_id) values(btrim(p_name),v_uid) returning id into v_id;
 insert into public.basketball_friend_tournament_players(tournament_id,user_id,seed,status,joined_at)
 values(v_id,v_uid,1,'accepted',now()),(v_id,v_ids[1],2,'invited',null),(v_id,v_ids[2],3,'invited',null),(v_id,v_ids[3],4,'invited',null);
 return jsonb_build_object('tournament_id',v_id,'status','lobby','invited',3);
end;$function$;

CREATE OR REPLACE FUNCTION public.basketball_reply_friend_tournament(p_tournament_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_t public.basketball_friend_tournaments%rowtype; v_count integer; v_p1 uuid;v_p2 uuid;v_p3 uuid;v_p4 uuid;v_ch1 uuid;v_ch2 uuid;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_t from public.basketball_friend_tournaments where id=p_tournament_id for update;
 if not found or v_t.status<>'lobby' then raise exception 'La invitación ya no está disponible.'; end if;
 update public.basketball_friend_tournament_players set status=case when p_accept then 'accepted' else 'declined' end,joined_at=case when p_accept then now() else null end
 where tournament_id=p_tournament_id and user_id=v_uid and status='invited';
 if not found then raise exception 'No tienes una invitación pendiente para este torneo.'; end if;
 if not p_accept then
  update public.basketball_friend_tournaments set status='cancelled',updated_at=now() where id=p_tournament_id;
  return jsonb_build_object('accepted',false,'cancelled',true);
 end if;
 select count(*) into v_count from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and status='accepted';
 if v_count=4 then
  select user_id into v_p1 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=1;
  select user_id into v_p2 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=2;
  select user_id into v_p3 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=3;
  select user_id into v_p4 from public.basketball_friend_tournament_players where tournament_id=p_tournament_id and seed=4;
  insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
  values(v_p1,v_p2,60,'medium') returning id into v_ch1;
  insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
  values(v_p3,v_p4,60,'medium') returning id into v_ch2;
  insert into public.basketball_friend_tournament_matches(tournament_id,round,slot,player_one,player_two,challenge_id,status)
  values(p_tournament_id,'semifinal',1,v_p1,v_p2,v_ch1,'challenge_sent'),
        (p_tournament_id,'semifinal',2,v_p3,v_p4,v_ch2,'challenge_sent');
  update public.basketball_friend_tournaments set status='semifinals',updated_at=now() where id=p_tournament_id;
 end if;
 return jsonb_build_object('accepted',true,'all_joined',v_count=4,'status',case when v_count=4 then 'semifinals' else 'lobby' end);
end;$function$;

CREATE OR REPLACE FUNCTION public.basketball_friend_tournament_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select coalesce(jsonb_agg(jsonb_build_object(
 'id',t.id,'name',t.name,'status',t.status,'created_at',t.created_at,'creator',cp.username,'reward_coins',t.reward_coins,
 'players',(select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'seed',tp.seed,'status',tp.status,'is_me',tp.user_id=auth.uid()) order by tp.seed),'[]'::jsonb)
  from public.basketball_friend_tournament_players tp join public.profiles p on p.id=tp.user_id where tp.tournament_id=t.id),
 'matches',(select coalesce(jsonb_agg(jsonb_build_object('round',m.round,'slot',m.slot,'player_one',p1.username,'player_two',p2.username,'status',m.status,'winner',pw.username,
   'score_one',(select r.score from public.basketball_duel_results r where r.match_id=m.duel_match_id and r.user_id=m.player_one),
   'score_two',(select r.score from public.basketball_duel_results r where r.match_id=m.duel_match_id and r.user_id=m.player_two)
  ) order by case m.round when 'semifinal' then 1 else 2 end,m.slot),'[]'::jsonb)
  from public.basketball_friend_tournament_matches m
  join public.profiles p1 on p1.id=m.player_one join public.profiles p2 on p2.id=m.player_two
  left join public.profiles pw on pw.id=m.winner_id where m.tournament_id=t.id)
) order by t.created_at desc),'[]'::jsonb)
from public.basketball_friend_tournaments t
join public.basketball_friend_tournament_players mine on mine.tournament_id=t.id and mine.user_id=auth.uid()
join public.profiles cp on cp.id=t.creator_id
where auth.uid() is not null;
$function$;

CREATE OR REPLACE FUNCTION public.basketball_reply_duel_challenge(p_challenge_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ch public.basketball_duel_challenges%rowtype; v_match uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select * into v_ch from public.basketball_duel_challenges where id=p_challenge_id and opponent_id=auth.uid() for update;
 if not found or v_ch.status<>'pending' then raise exception 'Este reto ya no está disponible.'; end if;
 if v_ch.expires_at<=now() then update public.basketball_duel_challenges set status='expired' where id=p_challenge_id; raise exception 'Este reto ha caducado.'; end if;
 if p_accept then
  insert into public.basketball_duel_matches(challenge_id,player_one,player_two,duration_seconds,difficulty)
  values(v_ch.id,v_ch.challenger_id,v_ch.opponent_id,v_ch.duration_seconds,v_ch.difficulty)
  on conflict(challenge_id) do update set challenge_id=excluded.challenge_id
  returning id into v_match;
  update public.basketball_duel_challenges set status='accepted',responded_at=now(),match_id=v_match where id=p_challenge_id;
  update public.basketball_friend_tournament_matches set duel_match_id=v_match,status='challenge_sent' where challenge_id=p_challenge_id;
 else
  update public.basketball_duel_challenges set status='declined',responded_at=now() where id=p_challenge_id;
 end if;
 return jsonb_build_object('accepted',p_accept,'match_id',v_match);
end; $function$;

CREATE OR REPLACE FUNCTION public.basketball_duel_start_match(p_match_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_m public.basketball_duel_matches%rowtype; v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_m from public.basketball_duel_matches where id=p_match_id and v_uid in (player_one,player_two) for update;
 if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
 if v_m.status='playing' and v_m.start_at is not null then
  return jsonb_build_object('match_id',v_m.id,'status',v_m.status,'start_at',v_m.start_at,'duration',v_m.duration_seconds,'difficulty',v_m.difficulty);
 end if;
 if v_m.status<>'ready' or not(v_m.player_one_joined and v_m.player_two_joined) then raise exception 'Los dos jugadores deben estar en la sala antes de iniciar.'; end if;
 update public.basketball_duel_matches set status='playing',start_at=clock_timestamp()+interval '5 seconds'
 where id=p_match_id returning * into v_m;
 update public.basketball_friend_tournament_matches set status='playing' where duel_match_id=p_match_id;
 return jsonb_build_object('match_id',v_m.id,'status',v_m.status,'start_at',v_m.start_at,'duration',v_m.duration_seconds,'difficulty',v_m.difficulty);
end; $function$;

CREATE OR REPLACE FUNCTION private.basketball_friend_tournament_on_duel_complete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_tm public.basketball_friend_tournament_matches%rowtype; v_winner uuid; v_score1 integer;v_score2 integer;v_shots1 integer;v_shots2 integer;v_streak1 integer;v_streak2 integer;v_time1 timestamptz;v_time2 timestamptz;v_challenge uuid;v_p1 uuid;v_p2 uuid;
begin
 if new.status<>'completed' or old.status='completed' then return new; end if;
 select * into v_tm from public.basketball_friend_tournament_matches where duel_match_id=new.id for update;
 if not found then return new; end if;
 select score,shots,best_streak,submitted_at into v_score1,v_shots1,v_streak1,v_time1 from public.basketball_duel_results where match_id=new.id and user_id=v_tm.player_one;
 select score,shots,best_streak,submitted_at into v_score2,v_shots2,v_streak2,v_time2 from public.basketball_duel_results where match_id=new.id and user_id=v_tm.player_two;
 v_winner:=case
  when v_score1>v_score2 then v_tm.player_one when v_score2>v_score1 then v_tm.player_two
  when v_score1*greatest(v_shots2,1)>v_score2*greatest(v_shots1,1) then v_tm.player_one
  when v_score2*greatest(v_shots1,1)>v_score1*greatest(v_shots2,1) then v_tm.player_two
  when v_streak1>v_streak2 then v_tm.player_one when v_streak2>v_streak1 then v_tm.player_two
  when v_time1<v_time2 then v_tm.player_one when v_time2<v_time1 then v_tm.player_two
  else least(v_tm.player_one,v_tm.player_two) end;
 update public.basketball_friend_tournament_matches set duel_match_id=new.id,winner_id=v_winner,status='completed' where id=v_tm.id;
 if v_tm.round='semifinal' then
  if (select count(*) from public.basketball_friend_tournament_matches where tournament_id=v_tm.tournament_id and round='semifinal' and status='completed')=2 then
   select winner_id into v_p1 from public.basketball_friend_tournament_matches where tournament_id=v_tm.tournament_id and round='semifinal' and slot=1;
   select winner_id into v_p2 from public.basketball_friend_tournament_matches where tournament_id=v_tm.tournament_id and round='semifinal' and slot=2;
   insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
   values(v_p1,v_p2,60,'medium') returning id into v_challenge;
   insert into public.basketball_friend_tournament_matches(tournament_id,round,slot,player_one,player_two,challenge_id,status)
   values(v_tm.tournament_id,'final',1,v_p1,v_p2,v_challenge,'challenge_sent');
   update public.basketball_friend_tournaments set status='final',updated_at=now() where id=v_tm.tournament_id;
  end if;
 else
  update public.basketball_friend_tournament_players set status=case when user_id=v_winner then 'champion' else 'eliminated' end
  where tournament_id=v_tm.tournament_id;
  update public.basketball_friend_tournaments set status='completed',updated_at=now() where id=v_tm.tournament_id;
  insert into public.basketball_profiles(user_id,coins) select v_winner,reward_coins from public.basketball_friend_tournaments where id=v_tm.tournament_id on conflict(user_id) do update set coins=public.basketball_profiles.coins+excluded.coins,updated_at=now();
 end if;
 return new;
end;$function$;


drop trigger if exists basketball_friend_tournament_duel_complete on public.basketball_duel_matches;
create trigger basketball_friend_tournament_duel_complete after update of status on public.basketball_duel_matches
for each row execute function private.basketball_friend_tournament_on_duel_complete();
revoke all on function private.basketball_friend_tournament_on_duel_complete() from public,anon,authenticated;
revoke all on function public.basketball_create_friend_tournament(text,text[]) from public,anon;
revoke all on function public.basketball_reply_friend_tournament(uuid,boolean) from public,anon;
revoke all on function public.basketball_friend_tournament_status() from public,anon;
revoke all on function public.basketball_reply_duel_challenge(uuid,boolean) from public,anon;
revoke all on function public.basketball_duel_start_match(uuid) from public,anon;
grant execute on function public.basketball_create_friend_tournament(text,text[]) to authenticated;
grant execute on function public.basketball_reply_friend_tournament(uuid,boolean) to authenticated;
grant execute on function public.basketball_friend_tournament_status() to authenticated;
grant execute on function public.basketball_reply_duel_challenge(uuid,boolean) to authenticated;
grant execute on function public.basketball_duel_start_match(uuid) to authenticated;
