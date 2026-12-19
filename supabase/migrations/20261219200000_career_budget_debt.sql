-- Modo Carrera: la economía semanal (salarios, ingresos, mantenimiento)
-- puede dejar el presupuesto en negativo. Ese negativo es la deuda del
-- club y debe poder guardarse; se acota para detectar errores de cálculo.
alter table public.career_save_clubs
  drop constraint if exists career_save_clubs_budget_check;
alter table public.career_save_clubs
  add constraint career_save_clubs_budget_check check (budget >= -50000000);
