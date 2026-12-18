alter table public.basketball_duel_matches add column if not exists start_at timestamptz;
create or replace function public.basketball_duel_start_match(p_match_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 return jsonb_build_object('match_id',v_m.id,'status',v_m.status,'start_at',v_m.start_at,'duration',v_m.duration_seconds,'difficulty',v_m.difficulty);
end; $$;
create or replace function public.basketball_duel_match_hub()
returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'opponent',p.username,'duration',m.duration_seconds,'difficulty',m.difficulty,'status',m.status,
 'mine_joined',case when m.player_one=auth.uid() then m.player_one_joined else m.player_two_joined end,
 'opponent_joined',case when m.player_one=auth.uid() then m.player_two_joined else m.player_one_joined end,
 'start_at',m.start_at,'created_at',m.created_at) order by m.created_at desc),'[]'::jsonb)
from public.basketball_duel_matches m join public.profiles p on p.id=case when m.player_one=auth.uid() then m.player_two else m.player_one end
where auth.uid() in (m.player_one,m.player_two) and m.status not in ('completed','cancelled');
$$;
revoke all on function public.basketball_duel_start_match(uuid) from public,anon;
grant execute on function public.basketball_duel_start_match(uuid) to authenticated;
