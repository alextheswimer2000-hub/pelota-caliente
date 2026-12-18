-- Sistema ELO de duelos: rating inicial 1000, K=32 y divisiones competitivas.
create table public.basketball_duel_ratings (
 user_id uuid primary key references auth.users(id) on delete cascade,
 rating integer not null default 1000 check (rating between 100 and 5000),
 peak_rating integer not null default 1000 check (peak_rating between 100 and 5000),
 games integer not null default 0 check (games>=0),
 wins integer not null default 0 check (wins>=0),
 losses integer not null default 0 check (losses>=0),
 draws integer not null default 0 check (draws>=0),
 updated_at timestamptz not null default now(),
 check (games=wins+losses+draws)
);
create table public.basketball_duel_rating_history (
 match_id uuid not null references public.basketball_duel_matches(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 rating_before integer not null,
 rating_after integer not null,
 rating_delta integer not null,
 opponent_rating_before integer not null,
 outcome text not null check (outcome in ('win','loss','draw')),
 created_at timestamptz not null default now(),
 primary key(match_id,user_id)
);
alter table public.basketball_duel_ratings enable row level security;
alter table public.basketball_duel_rating_history enable row level security;
revoke all on public.basketball_duel_ratings from anon,authenticated;
revoke all on public.basketball_duel_rating_history from anon,authenticated;

create or replace function public.basketball_duel_submit_result(p_match_id uuid,p_score integer,p_shots integer,p_best_streak integer)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_uid uuid:=auth.uid(); v_m public.basketball_duel_matches%rowtype;
 v_count integer; v_a integer; v_b integer; v_winner uuid;
 v_rating_a integer; v_rating_b integer; v_delta_a integer; v_delta_b integer;
 v_actual numeric; v_expected numeric; v_outcome_a text; v_outcome_b text;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_m from public.basketball_duel_matches where id=p_match_id and v_uid in(player_one,player_two) for update;
 if not found then raise exception 'Enfrentamiento no encontrado.'; end if;
 if p_score<0 or p_shots<p_score or p_shots>v_m.duration_seconds*2+5 or p_best_streak<0 or p_best_streak>p_score then raise exception 'Resultado no válido.'; end if;
 if v_m.status not in ('playing','completed') or v_m.start_at is null then raise exception 'El duelo todavía no ha comenzado.'; end if;
 if clock_timestamp()<v_m.start_at+make_interval(secs=>v_m.duration_seconds-3) then raise exception 'El tiempo de juego todavía no ha terminado.'; end if;
 if exists(select 1 from public.basketball_duel_results where match_id=p_match_id and user_id=v_uid) then raise exception 'Ya has enviado tu resultado.'; end if;
 insert into public.basketball_duel_results(match_id,user_id,score,shots,best_streak) values(p_match_id,v_uid,p_score,p_shots,p_best_streak);
 select count(*) into v_count from public.basketball_duel_results where match_id=p_match_id;
 if v_count=2 then
  select score into v_a from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_one;
  select score into v_b from public.basketball_duel_results where match_id=p_match_id and user_id=v_m.player_two;
  v_winner:=case when v_a>v_b then v_m.player_one when v_b>v_a then v_m.player_two else null end;
  insert into public.basketball_duel_ratings(user_id) values(v_m.player_one),(v_m.player_two) on conflict(user_id) do nothing;
  perform 1 from public.basketball_duel_ratings where user_id in(v_m.player_one,v_m.player_two) order by user_id for update;
  select rating into v_rating_a from public.basketball_duel_ratings where user_id=v_m.player_one;
  select rating into v_rating_b from public.basketball_duel_ratings where user_id=v_m.player_two;
  v_actual:=case when v_a>v_b then 1 when v_a=v_b then 0.5 else 0 end;
  v_expected:=1/(1+power(10::numeric,(v_rating_b-v_rating_a)::numeric/400));
  v_delta_a:=round(32*(v_actual-v_expected))::integer; v_delta_b:=-v_delta_a;
  v_outcome_a:=case when v_a>v_b then 'win' when v_a<v_b then 'loss' else 'draw' end;
  v_outcome_b:=case when v_b>v_a then 'win' when v_b<v_a then 'loss' else 'draw' end;
  update public.basketball_duel_ratings set rating=greatest(100,rating+v_delta_a),
   peak_rating=greatest(peak_rating,rating+v_delta_a),games=games+1,
   wins=wins+(case when v_outcome_a='win' then 1 else 0 end),
   losses=losses+(case when v_outcome_a='loss' then 1 else 0 end),
   draws=draws+(case when v_outcome_a='draw' then 1 else 0 end),updated_at=now()
   where user_id=v_m.player_one;
  update public.basketball_duel_ratings set rating=greatest(100,rating+v_delta_b),
   peak_rating=greatest(peak_rating,rating+v_delta_b),games=games+1,
   wins=wins+(case when v_outcome_b='win' then 1 else 0 end),
   losses=losses+(case when v_outcome_b='loss' then 1 else 0 end),
   draws=draws+(case when v_outcome_b='draw' then 1 else 0 end),updated_at=now()
   where user_id=v_m.player_two;
  insert into public.basketball_duel_rating_history(match_id,user_id,rating_before,rating_after,rating_delta,opponent_rating_before,outcome)
  values
   (p_match_id,v_m.player_one,v_rating_a,greatest(100,v_rating_a+v_delta_a),greatest(100,v_rating_a+v_delta_a)-v_rating_a,v_rating_b,v_outcome_a),
   (p_match_id,v_m.player_two,v_rating_b,greatest(100,v_rating_b+v_delta_b),greatest(100,v_rating_b+v_delta_b)-v_rating_b,v_rating_a,v_outcome_b);
  update public.basketball_duel_matches set status='completed' where id=p_match_id;
  return jsonb_build_object('submitted',true,'completed',true,'my_score',p_score,
   'player_one_score',v_a,'player_two_score',v_b,'winner_id',v_winner,'draw',v_winner is null,
   'rating_updated',true,
   'my_rating',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a) else greatest(100,v_rating_b+v_delta_b) end,
   'my_rating_delta',case when v_uid=v_m.player_one then greatest(100,v_rating_a+v_delta_a)-v_rating_a else greatest(100,v_rating_b+v_delta_b)-v_rating_b end);
 end if;
 return jsonb_build_object('submitted',true,'completed',false,'waiting_for_opponent',true,'my_score',p_score);
end;$function$;
revoke all on function public.basketball_duel_submit_result(uuid,integer,integer,integer) from public,anon;
grant execute on function public.basketball_duel_submit_result(uuid,integer,integer,integer) to authenticated;

create or replace function public.basketball_duel_rating_profile()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_uid uuid:=auth.uid(); v_r public.basketball_duel_ratings%rowtype; v_division text;
begin
 if v_uid is null then raise exception 'Inicia sesión.'; end if;
 select * into v_r from public.basketball_duel_ratings where user_id=v_uid;
 if not found then return jsonb_build_object('rating',1000,'peak_rating',1000,'games',0,'wins',0,'losses',0,'draws',0,'division','Bronce','next_rating',1100); end if;
 v_division:=case when v_r.rating>=1700 then 'Élite' when v_r.rating>=1500 then 'Platino' when v_r.rating>=1300 then 'Oro' when v_r.rating>=1100 then 'Plata' else 'Bronce' end;
 return jsonb_build_object('rating',v_r.rating,'peak_rating',v_r.peak_rating,'games',v_r.games,'wins',v_r.wins,'losses',v_r.losses,'draws',v_r.draws,'division',v_division,
  'next_rating',case when v_r.rating<1100 then 1100 when v_r.rating<1300 then 1300 when v_r.rating<1500 then 1500 when v_r.rating<1700 then 1700 else null end);
end;$function$;
revoke all on function public.basketball_duel_rating_profile() from public,anon;
grant execute on function public.basketball_duel_rating_profile() to authenticated;

create or replace function public.basketball_duel_elo_leaderboard()
returns jsonb language sql stable security definer set search_path=''
as $function$
 select jsonb_build_object('leaderboard',coalesce(jsonb_agg(jsonb_build_object('rank',rank,'username',username,'rating',rating,'division',division,'games',games,'wins',wins,'losses',losses,'draws',draws,'peak_rating',peak_rating) order by rank),'[]'::jsonb))
 from (
  select row_number() over(order by r.rating desc,r.wins desc,r.games desc,p.username)::integer rank,
   p.username,r.rating,r.peak_rating,r.games,r.wins,r.losses,r.draws,
   case when r.rating>=1700 then 'Élite' when r.rating>=1500 then 'Platino' when r.rating>=1300 then 'Oro' when r.rating>=1100 then 'Plata' else 'Bronce' end division
  from public.basketball_duel_ratings r join public.profiles p on p.id=r.user_id
  where r.games>0 order by r.rating desc,r.wins desc,r.games desc,p.username limit 20
 ) ranked;
$function$;
revoke all on function public.basketball_duel_elo_leaderboard() from public;
grant execute on function public.basketball_duel_elo_leaderboard() to anon,authenticated;