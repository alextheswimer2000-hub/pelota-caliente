create table if not exists public.basketball_duel_challenges (
 id uuid primary key default gen_random_uuid(),
 challenger_id uuid not null references auth.users(id) on delete cascade,
 opponent_id uuid not null references auth.users(id) on delete cascade,
 duration_seconds smallint not null default 60 check(duration_seconds in (30,60)),
 difficulty text not null default 'medium' check(difficulty in ('easy','medium','hard')),
 status text not null default 'pending' check(status in ('pending','accepted','declined','expired','cancelled')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '48 hours',
 responded_at timestamptz,
 check(challenger_id<>opponent_id)
);
create index if not exists basketball_duel_challenges_opponent_idx on public.basketball_duel_challenges(opponent_id,status,created_at desc);
create index if not exists basketball_duel_challenges_challenger_idx on public.basketball_duel_challenges(challenger_id,created_at desc);
alter table public.basketball_duel_challenges enable row level security;
revoke all on public.basketball_duel_challenges from anon,authenticated;
create or replace function public.basketball_create_duel_challenge(p_username text,p_duration integer default 60,p_difficulty text default 'medium')
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_target uuid; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para retar a un amigo.'; end if;
 if p_duration not in (30,60) then raise exception 'Duración no válida.'; end if;
 if p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
 select p.id into v_target from public.profiles p where lower(p.username)=lower(trim(p_username)) limit 1;
 if v_target is null or v_target=auth.uid() then raise exception 'Jugador no válido.'; end if;
 if not exists(select 1 from public.basketball_friends f where f.user_low=least(auth.uid(),v_target) and f.user_high=greatest(auth.uid(),v_target)) then raise exception 'Solo puedes retar a jugadores que sean tus amigos.'; end if;
 if exists(select 1 from public.basketball_duel_challenges d where d.challenger_id=auth.uid() and d.opponent_id=v_target and d.status='pending' and d.expires_at>now()) then raise exception 'Ya tienes un reto pendiente contra este jugador.'; end if;
 insert into public.basketball_duel_challenges(challenger_id,opponent_id,duration_seconds,difficulty)
 values(auth.uid(),v_target,p_duration::smallint,p_difficulty) returning id into v_id;
 return jsonb_build_object('challenge_id',v_id,'sent',true);
end; $$;
create or replace function public.basketball_reply_duel_challenge(p_challenge_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_status text; v_expires timestamptz;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select status,expires_at into v_status,v_expires from public.basketball_duel_challenges where id=p_challenge_id and opponent_id=auth.uid() for update;
 if v_status is null or v_status<>'pending' then raise exception 'Este reto ya no está disponible.'; end if;
 if v_expires<=now() then update public.basketball_duel_challenges set status='expired' where id=p_challenge_id; raise exception 'Este reto ha caducado.'; end if;
 update public.basketball_duel_challenges set status=case when p_accept then 'accepted' else 'declined' end,responded_at=now() where id=p_challenge_id;
 return jsonb_build_object('accepted',p_accept);
end; $$;
create or replace function public.basketball_duel_hub()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 update public.basketball_duel_challenges set status='expired' where opponent_id=v_uid and status='pending' and expires_at<=now();
 return jsonb_build_object(
 'incoming',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'username',p.username,'duration',d.duration_seconds,'difficulty',d.difficulty,'created_at',d.created_at) order by d.created_at desc) from public.basketball_duel_challenges d join public.profiles p on p.id=d.challenger_id where d.opponent_id=v_uid and d.status='pending' and d.expires_at>now()),'[]'::jsonb),
 'outgoing',coalesce((select jsonb_agg(jsonb_build_object('username',p.username,'duration',d.duration_seconds,'difficulty',d.difficulty,'status',d.status,'created_at',d.created_at) order by d.created_at desc) from public.basketball_duel_challenges d join public.profiles p on p.id=d.opponent_id where d.challenger_id=v_uid and d.created_at>now()-interval '30 days'),'[]'::jsonb));
end; $$;
revoke all on function public.basketball_create_duel_challenge(text,integer,text) from public,anon;
revoke all on function public.basketball_reply_duel_challenge(uuid,boolean) from public,anon;
revoke all on function public.basketball_duel_hub() from public,anon;
grant execute on function public.basketball_create_duel_challenge(text,integer,text),public.basketball_reply_duel_challenge(uuid,boolean),public.basketball_duel_hub() to authenticated;
