-- Algunas alineaciones no identifican la posición de los suplentes; conservar el dato desconocido.
alter table public.career_save_players alter column position drop not null;
