-- Competitive career history for Basket Arena. Reads only the signed-in player's history.
CREATE OR REPLACE FUNCTION public.basketball_monthly_career()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_month date:=date_trunc('month',(now() at time zone 'Europe/Madrid'))::date;
 v_history jsonb:='[]'::jsonb;
 v_seasons integer:=0;
 v_champions integer:=0;
 v_promotions integer:=0;
 v_best integer:=1;
 v_podiums integer:=0;
begin
 if v_user is null then raise exception 'Inicia sesión para consultar tu trayectoria.'; end if;
 with user_seasons as (
  select season_start from public.basketball_monthly_leagues
  where user_id=v_user and season_start<v_month
 ), base as (
  select m.user_id,m.season_start,m.division,
   coalesce((select max(s.score) from public.basketball_scores s
    where s.user_id=m.user_id and s.mode_seconds=60
     and s.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
     and s.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'),0)::integer score,
   (select min(s.created_at) from public.basketball_scores s
    where s.user_id=m.user_id and s.mode_seconds=60
     and s.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
     and s.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid'
     and s.score=(select max(s2.score) from public.basketball_scores s2
      where s2.user_id=m.user_id and s2.mode_seconds=60
       and s2.created_at>=m.season_start::timestamp at time zone 'Europe/Madrid'
       and s2.created_at<(m.season_start+interval '1 month')::timestamp at time zone 'Europe/Madrid')) achieved
  from public.basketball_monthly_leagues m
  where m.season_start in (select season_start from user_seasons)
 ), ranked as (
  select b.*,row_number() over(partition by b.season_start,b.division order by b.score desc,b.achieved asc nulls last,b.user_id) as position,
   count(*) over(partition by b.season_start,b.division) as division_size
  from base b
 ), mine as (
  select * from ranked where user_id=v_user
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'season_start',r.season_start,
   'division',r.division,
   'division_label',case r.division when 'bronze' then 'Bronce' when 'silver' then 'Plata' when 'gold' then 'Oro' else 'Élite' end,
   'rank',r.position,'division_size',r.division_size,'score',r.score,
   'champion',r.position=1 and r.score>0,
   'medal',case when r.position=1 and r.score>0 then '🥇' when r.position=2 and r.score>0 then '🥈' when r.position=3 and r.score>0 then '🥉' else null end,
   'movement',case when r.division_size>=6 and r.position<=3 and r.division<>'elite' then 'promoted'
    when r.division_size>=6 and r.position>r.division_size-3 and r.division<>'bronze' then 'relegated' else 'stay' end
  ) order by r.season_start desc),'[]'::jsonb),
  count(*)::integer,
  count(*) filter(where r.position=1 and r.score>0)::integer,
  count(*) filter(where r.division_size>=6 and r.position<=3 and r.division<>'elite')::integer,
  coalesce(max(case r.division when 'elite' then 4 when 'gold' then 3 when 'silver' then 2 else 1 end),1),
  count(*) filter(where r.position<=3 and r.score>0)::integer
 into v_history,v_seasons,v_champions,v_promotions,v_best,v_podiums
 from mine r;
 return jsonb_build_object('seasons_played',v_seasons,'championships',v_champions,
  'promotions',v_promotions,'podiums',v_podiums,
  'best_division',case v_best when 4 then 'elite' when 3 then 'gold' when 2 then 'silver' else 'bronze' end,
  'history',v_history);
end; $function$

revoke all on function public.basketball_monthly_career() from public,anon;
grant execute on function public.basketball_monthly_career() to authenticated;
