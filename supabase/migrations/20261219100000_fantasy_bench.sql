-- Banquillo Fantasy: columna, snapshot y validación.
alter table public.fantasy_team_settings add column if not exists bench_assignments jsonb not null default '{}'::jsonb;
alter table public.fantasy_round_snapshots add column if not exists bench_assignments jsonb not null default '{}'::jsonb;
