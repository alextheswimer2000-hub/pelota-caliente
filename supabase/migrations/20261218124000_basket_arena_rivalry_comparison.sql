-- Basket Arena: private friend-to-friend head-to-head rivalry comparison

CREATE OR REPLACE FUNCTION public.basketball_duel_rivalry(p_opponent_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_me uuid:=auth.uid();
 v_opponent uuid;
 v_name text;
 v_total integer:=0;
 v_wins integer:=0;
 v_losses integer:=0;
 v_draws integer:=0;
 v_my_points bigint:=0;
 v_their_points bigint:=0;
 v_my_rating integer:=1000;
 v_their_rating integer:=1000;
 v_recent jsonb:='[]'::jsonb;
 v_current_streak integer:=0;
 v_streak_type text:='none';
 v_row record;
 v_seen_break boolean:=false;
begin
 if v_me is null then raise exception 'Debes iniciar sesión para consultar rivalidades.'; end if;
 if nullif(btrim(p_opponent_username),'') is null then raise exception 'Escribe el nombre de usuario de tu rival.'; end if;
 select p.id,p.username into v_opponent,v_name
 from public.profiles p where lower(p.username)=lower(btrim(p_opponent_username)) limit 1;
 if v_opponent is null then raise exception 'No se ha encontrado ese jugador.'; end if;
 if v_opponent=v_me then raise exception 'No puedes consultar una rivalidad contigo mismo.'; end if;
 if not exists (select 1 from public.basketball_friends f where f.user_low=least(v_me,v_opponent) and f.user_high=greatest(v_me,v_opponent)) then raise exception 'Solo puedes consultar rivalidades con jugadores que estén en tu lista de amigos.'; end if;

 with pair_matches as (
  select m.id,m.created_at,m.duration_seconds,m.difficulty,
   me.score my_score,opp.score opponent_score,
   case when me.score>opp.score then 'won' when me.score<opp.score then 'lost' else 'draw' end outcome
  from public.basketball_duel_matches m
  join public.basketball_duel_results me on me.match_id=m.id and me.user_id=v_me
  join public.basketball_duel_results opp on opp.match_id=m.id and opp.user_id=v_opponent
  where m.status='completed'
 )
 select count(*)::integer,
  count(*) filter(where outcome='won')::integer,
  count(*) filter(where outcome='lost')::integer,
  count(*) filter(where outcome='draw')::integer,
  coalesce(sum(my_score),0),coalesce(sum(opponent_score),0)
 into v_total,v_wins,v_losses,v_draws,v_my_points,v_their_points
 from pair_matches;
 select coalesce(r.rating,1000) into v_my_rating from (select 1) x left join public.basketball_duel_ratings r on r.user_id=v_me;
 select coalesce(r.rating,1000) into v_their_rating from (select 1) x left join public.basketball_duel_ratings r on r.user_id=v_opponent;

 for v_row in
  select case when me.score>opp.score then 'won' when me.score<opp.score then 'lost' else 'draw' end outcome
  from public.basketball_duel_matches m
  join public.basketball_duel_results me on me.match_id=m.id and me.user_id=v_me
  join public.basketball_duel_results opp on opp.match_id=m.id and opp.user_id=v_opponent
  where m.status='completed'
  order by greatest(me.submitted_at,opp.submitted_at) desc
 loop
  if not v_seen_break then
   if v_current_streak=0 then v_streak_type:=v_row.outcome; end if;
   if v_row.outcome=v_streak_type then v_current_streak:=v_current_streak+1;
   else v_seen_break:=true; end if;
  end if;
 end loop;

 select coalesce(jsonb_agg(jsonb_build_object(
  'date',q.played_at,'my_score',q.my_score,'opponent_score',q.opponent_score,
  'outcome',q.outcome,'duration_seconds',q.duration_seconds,'difficulty',q.difficulty
 ) order by q.played_at desc),'[]'::jsonb)
 into v_recent
 from (
  select greatest(me.submitted_at,opp.submitted_at) played_at,me.score my_score,opp.score opponent_score,
   m.duration_seconds,m.difficulty,
   case when me.score>opp.score then 'won' when me.score<opp.score then 'lost' else 'draw' end outcome
  from public.basketball_duel_matches m
  join public.basketball_duel_results me on me.match_id=m.id and me.user_id=v_me
  join public.basketball_duel_results opp on opp.match_id=m.id and opp.user_id=v_opponent
  where m.status='completed'
  order by greatest(me.submitted_at,opp.submitted_at) desc limit 10
 ) q;
 return jsonb_build_object(
  'opponent',v_name,'played',v_total,'wins',v_wins,'losses',v_losses,'draws',v_draws,
  'win_rate',case when v_total>0 then round(100.0*v_wins/v_total,1) else 0 end,
  'my_points',v_my_points,'opponent_points',v_their_points,'point_difference',v_my_points-v_their_points,
  'my_rating',v_my_rating,'opponent_rating',v_their_rating,'elo_difference',v_my_rating-v_their_rating,
  'current_streak',v_current_streak,'streak_type',v_streak_type,'recent_matches',v_recent
 );
end;
$function$

REVOKE ALL ON FUNCTION public.basketball_duel_rivalry(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.basketball_duel_rivalry(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.basketball_duel_rivalry(text) TO authenticated;
