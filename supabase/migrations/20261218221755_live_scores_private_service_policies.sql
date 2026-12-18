-- Explicit service-role policies for private Edge Function state.
create policy live_scores_cache_service_role
on private.live_scores_cache
for all
to service_role
using (true)
with check (true);

create policy live_scores_rate_limits_service_role
on private.live_scores_rate_limits
for all
to service_role
using (true)
with check (true);
