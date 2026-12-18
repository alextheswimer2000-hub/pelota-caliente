-- Formato de username en servidor (auditoría 2026-12-18).
alter table public.profiles
  add constraint profiles_username_format
  check (username is null or username ~ '^[A-Za-z0-9_.-]{3,24}$');
