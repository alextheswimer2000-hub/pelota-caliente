create table if not exists public.basketball_duel_matches (
 id uuid primary key default gen_random_uuid(),
 challenge_id uuid not null unique references public.basketball_duel_challenges(id) on delete cascade,
 player_one uuid not null references auth.users(id) on delete cascade,
 player_two uuid not null references auth.users(id) on delete cascade,
 duration_seconds smallint not null check(duration_seconds in (30,60)),
 difficulty text not null check(difficulty in ('easy','medium','hard')),
 player_one_joined boolean not null default false,
 player_two_joined boolean not null default false,
 status text not null default 'waiting' check(status in ('waiting','ready','playing','completed','cancelled')),
 created_at timestamptz not null default now(),
 ready_at timestamptz,
 check(player_one<>player_two)
);
alter table public.basketball_duel_matches enable row level security;
revoke all on public.basketball_duel_matches from anon,authenticated;
alter table public.basketball_duel_challenges add column if not exists match_id uuid references public.basketball_duel_matches(id);
create or replace function public.basketball_reply_duel_challenge(p_challenge_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_ch public.basketball_duel_challenges%rowtype; v_match uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select * into v_ch from public.basketball_duel_challenges where id=p_challenge_id and opponent_id=auth.uid() for update;
 if not found or v_ch.status<>'pending' then raise exception 'Este reto ya no está disponible.'; end if;
 if v_ch.expires_at<=now() then update public.basketball_duel_challenges set status='expired' where id=p_challenge_id; raise exception 'Este reto ha caducado.'; end if;
 if p_accept then
  insert into public.basketball_duel_matches(challenge_id,player_one,player_two,duration_seconds,difficulty)
  values(v_ch.id,v_ch.challenger_id,v_ch.opponent_id,v_ch.duration_seconds,v_ch.difficulty)
  on conflict(challenge_id) do update set challenge_id=excluded.challenge_id returning id into v_match;
  update public.basketball_duel_challenges set status='accepted',responded_at=now(),match_id=v_match where id=p_challenge_id;
 else update public.basketball_duel_challenges set status='declined',responded_at=now() where id=p_challenge_id;
 end if;
 return jsonb_build_object('accepted',p_accept,'match_id',v_match);
end; $$;
create or replace function public.basketball_duel_join_match(p_match_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_m public.basketball_duel_matches%rowtype; v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_m from public.basketball_duel_matches where id=p_match_id and v_uid in (player_one,player_two) for update;
 if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
 if v_m.status in ('completed','cancelled') then raise exception 'Este enfrentamiento ya ha terminado.'; end if;
 if v_uid=v_m.player_one then update public.basketball_duel_matches set player_one_joined=true where id=p_match_id;
 else update public.basketball_duel_matches set player_two_joined=true where id=p_match_id; end if;
 select * into v_m from public.basketball_duel_matches where id=p_match_id;
 if v_m.player_one_joined and v_m.player_two_joined and v_m.status='waiting' then
  update public.basketball_duel_matches set status='ready',ready_at=now() where id=p_match_id returning * into v_m;
 end if;
 return jsonb_build_object('match_id',v_m.id,'status',v_m.status,'duration',v_m.duration_seconds,'difficulty',v_m.difficulty,
 'opponent_joined',case when v_uid=v_m.player_one then v_m.player_two_joined else v_m.player_one_joined end,
 'both_ready',v_m.player_one_joined and v_m.player_two_joined);
end; $$;
create or replace function public.basketball_duel_match_hub()
returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'opponent',p.username,'duration',m.duration_seconds,'difficulty',m.difficulty,'status',m.status,
 'mine_joined',case when m.player_one=auth.uid() then m.player_one_joined else m.player_two_joined end,
 'opponent_joined',case when m.player_one=auth.uid() then m.player_two_joined else m.player_one_joined end,'created_at',m.created_at)
 order by m.created_at desc),'[]'::jsonb)
from public.basketball_duel_matches m join public.profiles p on p.id=case when m.player_one=auth.uid() then m.player_two else m.player_one end
where auth.uid() in (m.player_one,m.player_two) and m.status not in ('completed','cancelled');
$$;
revoke all on function public.basketball_reply_duel_challenge(uuid,boolean) from public,anon;
revoke all on function public.basketball_duel_join_match(uuid) from public,anon;
revoke all on function public.basketball_duel_match_hub() from public,anon;
grant execute on function public.basketball_reply_duel_challenge(uuid,boolean),public.basketball_duel_join_match(uuid),public.basketball_duel_match_hub() to authenticated;
