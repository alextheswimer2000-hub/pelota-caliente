-- El chat muestra el avatar de profiles en el espejo público.
-- El avatar nunca se acepta del cliente: el trigger lo obtiene de profiles.

begin;

alter table public.live_chat_public
  add column if not exists avatar_choice text not null default '⚽'
  check (avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥'));

update public.live_chat_public cp
set avatar_choice = case
  when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice
  else '⚽'
end
from public.live_chat_messages m
left join public.profiles p on p.id = m.user_id
where cp.id = m.id;

create or replace function public.sync_live_chat_public()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  chosen_avatar text;
begin
  if tg_op = 'DELETE' then
    delete from public.live_chat_public where id = old.id;
    return old;
  end if;

  select case
    when p.avatar_choice in ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥') then p.avatar_choice
    else '⚽'
  end
  into chosen_avatar
  from public.profiles p
  where p.id = new.user_id;

  chosen_avatar := coalesce(chosen_avatar,'⚽');

  insert into public.live_chat_public (id,display_name,message,created_at,avatar_choice)
  values (new.id,new.display_name,new.message,new.created_at,chosen_avatar)
  on conflict (id) do update
    set display_name = excluded.display_name,
        message = excluded.message,
        created_at = excluded.created_at,
        avatar_choice = excluded.avatar_choice;
  return new;
end;
$function$;

revoke all on function public.sync_live_chat_public()
  from public, anon, authenticated;

commit;
