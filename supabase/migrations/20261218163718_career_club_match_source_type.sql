alter table public.career_club_match_stats
  add column if not exists source_type text not null default 'external';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.career_club_match_stats'::regclass
      and conname = 'career_club_match_stats_source_type_check'
  ) then
    alter table public.career_club_match_stats
      add constraint career_club_match_stats_source_type_check
      check (source_type in ('official', 'external'));
  end if;
end
$$;

create or replace view public.career_club_match_history
with (security_invoker = true)
as
select
  s.id,
  s.provider,
  s.provider_match_id,
  s.provider_team_id,
  s.club_id,
  c.name as club_name,
  c.short_name as club_short_name,
  c.logo_url,
  s.competition_slug,
  co.name as competition_name,
  s.season,
  s.match_date,
  s.round_label,
  s.team_side,
  s.team_name,
  s.opponent_provider_team_id,
  s.opponent_name,
  s.score_for,
  s.score_against,
  s.match_status,
  s.team_stats,
  s.advanced_stats,
  s.match_metadata,
  s.source,
  s.source_updated_at,
  s.source_type
from public.career_club_match_stats s
left join public.career_clubs c on c.id = s.club_id
left join public.career_competitions co on co.slug = s.competition_slug;

grant select on public.career_club_match_history to anon, authenticated;
