-- Perfiles: dejar de exponer todos los perfiles a anon (auditoría 2026-12-18).
-- El frontend solo lee el perfil propio con sesión iniciada.
drop policy if exists "read profiles" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);
