-- Desactiva el monedero paralelo antiguo sin borrar sus datos.
-- El único saldo público de comunidad pasa a ser user_point_wallets.
revoke all on table public.site_reward_wallets from public, anon, authenticated;
drop policy if exists "Users read own reward wallet" on public.site_reward_wallets;
revoke all on function public.record_site_activity() from public, anon, authenticated;
grant execute on function public.record_site_activity() to service_role;
