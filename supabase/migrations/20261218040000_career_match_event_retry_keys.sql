alter table public.career_save_match_events
  add column if not exists event_key text;
alter table public.career_save_match_decisions
  add column if not exists decision_key text;

create unique index if not exists career_save_match_events_fixture_event_key_uidx
  on public.career_save_match_events(fixture_id,event_key)
  where event_key is not null;
create unique index if not exists career_save_match_decisions_fixture_decision_key_uidx
  on public.career_save_match_decisions(fixture_id,decision_key)
  where decision_key is not null;