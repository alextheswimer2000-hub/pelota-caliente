drop index if exists public.career_save_match_events_fixture_event_key_uidx;
drop index if exists public.career_save_match_decisions_fixture_decision_key_uidx;

-- Índices únicos no parciales: PostgREST puede inferirlos en onConflict.
-- Las filas antiguas con clave NULL siguen admitidas (NULLS DISTINCT).
create unique index career_save_match_events_fixture_event_key_uidx
  on public.career_save_match_events(fixture_id,event_key);
create unique index career_save_match_decisions_fixture_decision_key_uidx
  on public.career_save_match_decisions(fixture_id,decision_key);