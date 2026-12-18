create table if not exists public.basketball_friend_requests (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 check(sender_id<>recipient_id)
);
create unique index if not exists basketball_friend_requests_pending_pair
 on public.basketball_friend_requests(sender_id,recipient_id) where status='pending';
create table if not exists public.basketball_friends (
 user_low uuid not null references auth.users(id) on delete cascade,
 user_high uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_low,user_high),
 check(user_low<user_high)
);
alter table public.basketball_friend_requests enable row level security;
alter table public.basketball_friends enable row level security;
revoke all on public.basketball_friend_requests,public.basketball_friends from anon,authenticated;
create or replace function public.basketball_send_friend_request(p_username text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_target uuid; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para añadir amigos.'; end if;
 if length(trim(coalesce(p_username,'')))<3 then raise exception 'Introduce un nombre de usuario de al menos 3 caracteres.'; end if;
 select p.id into v_target from public.profiles p where lower(p.username)=lower(trim(p_username)) limit 1;
 if v_target is null then raise exception 'No encontramos ese jugador.'; end if;
 if v_target=auth.uid() then raise exception 'No puedes enviarte una solicitud a ti mismo.'; end if;
 if exists(select 1 from public.basketball_friends f where f.user_low=least(auth.uid(),v_target) and f.user_high=greatest(auth.uid(),v_target)) then raise exception 'Este jugador ya está entre tus amigos.'; end if;
 if exists(select 1 from public.basketball_friend_requests r where r.sender_id=v_target and r.recipient_id=auth.uid() and r.status='pending') then raise exception 'Este jugador ya te ha enviado una solicitud. Revisa las recibidas.'; end if;
 insert into public.basketball_friend_requests(sender_id,recipient_id) values(auth.uid(),v_target)
 on conflict(sender_id,recipient_id) where status='pending' do nothing returning id into v_id;
 if v_id is null then raise exception 'Ya has enviado una solicitud pendiente.'; end if;
 return jsonb_build_object('sent',true);
end; $$;
create or replace function public.basketball_friend_request_reply(p_request_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_sender uuid; v_status text;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select sender_id,status into v_sender,v_status from public.basketball_friend_requests where id=p_request_id and recipient_id=auth.uid() for update;
 if v_status is null or v_status<>'pending' then raise exception 'La solicitud ya no está disponible.'; end if;
 update public.basketball_friend_requests set status=case when p_accept then 'accepted' else 'rejected' end,responded_at=now() where id=p_request_id;
 if p_accept then insert into public.basketball_friends(user_low,user_high) values(least(auth.uid(),v_sender),greatest(auth.uid(),v_sender)) on conflict do nothing; end if;
 return jsonb_build_object('accepted',p_accept);
end; $$;
create or replace function public.basketball_friend_hub()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 return jsonb_build_object(
 'friends',coalesce((select jsonb_agg(jsonb_build_object('username',p.username,'since',f.created_at) order by p.username) from public.basketball_friends f join public.profiles p on p.id=case when f.user_low=v_uid then f.user_high else f.user_low end where f.user_low=v_uid or f.user_high=v_uid),'[]'::jsonb),
 'incoming',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'username',p.username,'created_at',r.created_at) order by r.created_at desc) from public.basketball_friend_requests r join public.profiles p on p.id=r.sender_id where r.recipient_id=v_uid and r.status='pending'),'[]'::jsonb),
 'outgoing',coalesce((select jsonb_agg(jsonb_build_object('username',p.username,'created_at',r.created_at) order by r.created_at desc) from public.basketball_friend_requests r join public.profiles p on p.id=r.recipient_id where r.sender_id=v_uid and r.status='pending'),'[]'::jsonb));
end; $$;
create or replace function public.basketball_remove_friend(p_username text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_target uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select id into v_target from public.profiles where lower(username)=lower(trim(p_username)) limit 1;
 if v_target is null then return false; end if;
 delete from public.basketball_friends where user_low=least(auth.uid(),v_target) and user_high=greatest(auth.uid(),v_target);
 return found;
end; $$;
revoke all on function public.basketball_send_friend_request(text) from public,anon;
revoke all on function public.basketball_friend_request_reply(uuid,boolean) from public,anon;
revoke all on function public.basketball_friend_hub() from public,anon;
revoke all on function public.basketball_remove_friend(text) from public,anon;
grant execute on function public.basketball_send_friend_request(text),public.basketball_friend_request_reply(uuid,boolean),public.basketball_friend_hub(),public.basketball_remove_friend(text) to authenticated;
