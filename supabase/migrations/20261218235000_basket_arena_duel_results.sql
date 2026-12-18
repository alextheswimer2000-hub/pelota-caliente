create table if not exists public.basketball_duel_results (
 match_id uuid not null references public.basketball_duel_matches(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 score integer not null check(score>=0),
 shots integer not null check(shots>=score),
 best_streak integer not null check(best_streak>=0 and best_streak<=score),
 submitted_at timestamptz not null default now(),
 primary key(match_id,user_id)
);
alter table public.basketball_duel_results enable row level security;
revoke all on public.basketball_duel_results from anon,authenticated;
create or replace function public.basketball_duel_submit_result(p_match_id uuid,p_score integer,p_shots integer,p_best_streak integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_m public.basketball_duel_matches%rowtype; v_count integer; v_a integer; v_b integer; v_winner uuid;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 if p_score<0 or p_shots<p_score or p_best_streak<0 or p_best_streak>p_score then raise exception 'Resultado no válido.'; end if;
 select * into v_m from public.basketball_duel_matches where id=p_match_id and v_uid in(player_one,player_two) for update;
 if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
 if p_shots>v_m.duration_seconds*2+5 then raise exception 'Número de lanzamientos no válido.'; end if;
 if v_m.status not in ('playing','completed') or v_m.start_at is null then raise exception 'El duelo todavía no ha comenzado.'; end if;
 if clock_timestamp()<v_m.start_at+make_interval(secs=>v_m.duration_seconds-3) then raise exception 'El tiempo de juego todavía no ha terminado.'; end if;
 if exists(select 1 from public.basketball_duel_results where match_id=p_match_id and user_id=v_uid) then raise exception 'Ya has enviado tu resultado.'; end if;
 insert into public.basketball_duel_results(match_id,user_id,score,shots,best_streak) values(p_match_id,v_uid,p_score,p_shots,p_best_streak);
 select count(*) into v_count from public.basketball_duel_results where match_id=p_match_id;
 if v_count=2 then
  select score into v_a from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_one;
  select score into v_b from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_two;
  v_winner:=case when v_a>v_b then v_m.player_one when v_b>v_a then v_m.player_two else null end;
  update public.basketball_duel_matches set status='completed' where id=p_match_id;
  return jsonb_build_object('submitted',true,'completed',true,'my_score',p_score,'player_one_score',v_a,'player_two_score',v_b,'winner_id',v_winner,'draw',v_winner is null);
 end if;
 return jsonb_build_object('submitted',true,'completed',false,'waiting_for_opponent',true,'my_score',p_score);
end; $$;
create or replace function public.basketball_duel_match_hub()
returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'opponent',p.username,'duration',m.duration_seconds,'difficulty',m.difficulty,'status',m.status,
 'mine_joined',case when m.player_one=auth.uid() then m.player_one_joined else m.player_two_joined end,
 'opponent_joined',case when m.player_one=auth.uid() then m.player_two_joined else m.player_one_joined end,'start_at',m.start_at,
 'my_score',(select r.score from public.basketball_duel_results r where r.match_id=m.id and r.user_id=auth.uid()),
 'opponent_score',(select r.score from public.basketball_duel_results r where r.match_id=m.id and r.user_id<>auth.uid()),
 'created_at',m.created_at) order by m.created_at desc),'[]'::jsonb)
from public.basketball_duel_matches m join public.profiles p on p.id=case when m.player_one=auth.uid() then m.player_two else m.player_one end
where auth.uid() in (m.player_one,m.player_two) and m.status not in ('cancelled');
$$;
revoke all on function public.basketball_duel_submit_result(uuid,integer,integer,integer) from public,anon;
grant execute on function public.basketball_duel_submit_result(uuid,integer,integer,integer) to authenticated;
