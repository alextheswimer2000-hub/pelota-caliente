-- Seasonal lifetime rewards: 500, 700, 900, 1200 and 1500 made baskets.
update public.basketball_profiles p
set owned_balls = array(
  select distinct ball_id
  from unnest(
    p.owned_balls
    || case when p.total_baskets >= 500 then array['christmas']::text[] else array[]::text[] end
    || case when p.total_baskets >= 700 then array['champions']::text[] else array[]::text[] end
    || case when p.total_baskets >= 900 then array['nba']::text[] else array[]::text[] end
    || case when p.total_baskets >= 1200 then array['halloween']::text[] else array[]::text[] end
    || case when p.total_baskets >= 1500 then array['legend']::text[] else array[]::text[] end
  ) as earned(ball_id)
  where ball_id is not null
  order by ball_id
),
updated_at = now()
where p.total_baskets >= 500;

create or replace function public.basketball_award_milestone_balls()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_made integer := greatest(coalesce(new.score, 0), 0);
begin
  if old.completed_at is null and new.completed_at is not null and v_made > 0 then
    if auth.uid() is distinct from new.user_id then
      raise exception 'No se puede actualizar el progreso de otro jugador.';
    end if;

    update public.basketball_profiles p
    set total_baskets = p.total_baskets + v_made,
        owned_balls = array(
          select distinct ball_id
          from unnest(
            p.owned_balls
            || case when p.total_baskets + v_made >= 25 then array['ice']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 75 then array['electric']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 150 then array['carbon']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 300 then array['diamond']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 500 then array['christmas']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 700 then array['champions']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 900 then array['nba']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 1200 then array['halloween']::text[] else array[]::text[] end
            || case when p.total_baskets + v_made >= 1500 then array['legend']::text[] else array[]::text[] end
          ) as earned(ball_id)
          where ball_id is not null
          order by ball_id
        ),
        updated_at = now()
    where p.user_id = new.user_id;
  end if;
  return new;
end;
$$;

revoke all on function public.basketball_award_milestone_balls() from public, anon, authenticated;
