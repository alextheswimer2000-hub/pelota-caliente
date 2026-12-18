-- Permite que el sincronizador Fantasy use LaLiga 2 y EFL Championship.
alter table public.competitions
  drop constraint if exists competitions_slug_check;

alter table public.competitions
  add constraint competitions_slug_check
  check (slug = any (array[
    'laliga'::text,
    'laliga2'::text,
    'premier'::text,
    'champions'::text,
    'championship'::text
  ]));

insert into public.competitions (slug, name)
values
  ('laliga2', 'LaLiga 2'),
  ('championship', 'EFL Championship')
on conflict (slug) do update
set name = excluded.name;
