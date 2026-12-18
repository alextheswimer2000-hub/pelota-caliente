-- Keep the secret streak reward tied to the verified best_streak field.
create or replace function public.basketball_award_milestone_balls()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_made integer := greatest(coalesce(new.score, 0), 0);
begin
  if old.completed_at is null and new.completed_at is not null and v_made > 0 then
    if auth.uid() is distinct from new.user_id then raise exception 'No se puede actualizar el progreso de otro jugador.'; end if;
    update public.basketball_profiles p
    set total_baskets=p.total_baskets+v_made,
      owned_balls=array(
        select distinct ball_id from unnest(
          p.owned_balls
          || case when p.total_baskets+v_made>=25 then array['ice']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=75 then array['electric']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=150 then array['carbon']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=300 then array['diamond']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=500 then array['christmas']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=700 then array['champions']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=900 then array['nba']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=1200 then array['halloween']::text[] else array[]::text[] end
          || case when p.total_baskets+v_made>=1500 then array['legend']::text[] else array[]::text[] end
          || case when new.shots>=10 and new.score::numeric/new.shots>=0.80 then array['sniper']::text[] else array[]::text[] end
          || case when exists(select 1 from public.basketball_scores s where s.user_id=new.user_id
            and s.created_at >= (now() at time zone 'Europe/Madrid')::date::timestamp at time zone 'Europe/Madrid'
            and s.created_at < ((now() at time zone 'Europe/Madrid')::date+1)::timestamp at time zone 'Europe/Madrid'
            and s.best_streak>=12) then array['streakmaster']::text[] else array[]::text[] end
        ) as earned(ball_id) where ball_id is not null order by ball_id
      ),updated_at=now()
    where p.user_id=new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.basketball_award_milestone_balls() from public, anon, authenticated;
