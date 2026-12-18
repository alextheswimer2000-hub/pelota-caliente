create or replace function public.basketball_reward_history()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(entry order by claimed_at desc),'[]'::jsonb)
 from (
  select jsonb_build_object('type','weekly','period',w.week_start,'claimed_at',w.claimed_at,
   'rank',case w.reward when 'weekly_first' then 1 when 'weeklychamp' then 1 when 'weekly_second' then 2 when 'weekly_third' then 3 else null end,
   'reward',case w.reward when 'weekly_first' then 'Campeón semanal' when 'weeklychamp' then 'Campeón semanal' when 'weekly_second' then 'Segundo puesto semanal' when 'weekly_third' then 'Tercer puesto semanal' else 'Participación semanal' end,
   'coins',case w.reward when 'weekly_first' then 100 when 'weeklychamp' then 100 when 'weekly_second' then 60 when 'weekly_third' then 40 else 10 end,
   'trophy',w.reward in ('weekly_first','weeklychamp')) entry,w.claimed_at
  from public.basketball_weekly_claims w where w.user_id=auth.uid()
  union all
  select jsonb_build_object('type','monthly','period',m.season_start,'claimed_at',m.claimed_at,
   'rank',case m.reward when 'monthly_first' then 1 when 'monthlychamp' then 1 when 'monthly_second' then 2 when 'monthly_third' then 3 else null end,
   'reward',case m.reward when 'monthly_first' then 'Campeón mensual' when 'monthlychamp' then 'Campeón mensual' when 'monthly_second' then 'Segundo puesto mensual' when 'monthly_third' then 'Tercer puesto mensual' else 'Participación mensual' end,
   'coins',case m.reward when 'monthly_first' then 150 when 'monthlychamp' then 150 when 'monthly_second' then 100 when 'monthly_third' then 60 else 25 end,
   'trophy',m.reward in ('monthly_first','monthlychamp')) entry,m.claimed_at
  from public.basketball_monthly_claims m where m.user_id=auth.uid()
 ) history limit 50;
$$;
revoke all on function public.basketball_reward_history() from public,anon;
grant execute on function public.basketball_reward_history() to authenticated;