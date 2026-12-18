alter table public.basketball_profiles
  add column if not exists total_baskets integer not null default 0
  check (total_baskets >= 0);

-- Reconstruct the lifetime counter from completed, server-recorded runs.
update public.basketball_profiles p
set total_baskets = coalesce(r.total_made, 0),
    owned_balls = array(
      select distinct ball_id
      from unnest(
        p.owned_balls
        || case when coalesce(r.total_made,0) >= 25 then array['ice']::text[] else array[]::text[] end
        || case when coalesce(r.total_made,0) >= 75 then array['electric']::text[] else array[]::text[] end
        || case when coalesce(r.total_made,0) >= 150 then array['carbon']::text[] else array[]::text[] end
        || case when coalesce(r.total_made,0) >= 300 then array['diamond']::text[] else array[]::text[] end
      ) as earned(ball_id)
      where ball_id is not null
      order by ball_id
    ),
    updated_at = now()
from (
  select user_id, sum(score)::integer as total_made
  from public.basketball_runs
  where completed_at is not null
  group by user_id
) r
where p.user_id = r.user_id;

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

drop trigger if exists basketball_award_milestone_balls on public.basketball_runs;
create trigger basketball_award_milestone_balls
after update of completed_at on public.basketball_runs
for each row
when (old.completed_at is null and new.completed_at is not null)
execute function public.basketball_award_milestone_balls();