-- El catálogo puede carecer de edad o media verificada; no rellenar esos datos con valores ficticios.
alter table public.career_save_players alter column age drop not null;
alter table public.career_save_players alter column current_overall drop not null;
