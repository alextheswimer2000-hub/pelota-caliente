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
  insert into public.basketball_profiles(user_id,coins) values(v_winner,100) on conflict(user_id) do update set coins=public.basketball_profiles.coins+100,updated_at=now();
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
grant execute on function public.basketball_create_friend_tournament(text,text[]) to authenticated;
grant execute on function public.basketball_reply_friend_tournament(uuid,boolean) to authenticated;
grant execute on function public.basketball_friend_tournament_status() to authenticated;
grant execute on function public.basketball_reply_duel_challenge(uuid,boolean) to authenticated;
