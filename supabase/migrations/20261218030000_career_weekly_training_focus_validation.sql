create or replace function public.career_apply_weekly_training(
 p_save_id uuid,
 p_player_id uuid,
 p_week_start date,
 p_fitness smallint,
 p_focus text,
 p_progress_gain integer
)
returns boolean
language plpgsql
security invoker
set search_path=public
as $function$
declare
 v_development jsonb;
 v_save_owner uuid;
begin
 if auth.uid() is null then raise exception 'Se requiere una sesión autenticada'; end if;
 if p_fitness < 20 or p_fitness > 100 or p_progress_gain < 0 or p_progress_gain > 20 then
  raise exception 'Valores de entrenamiento no válidos';
 end if;
 if coalesce(p_focus,'') not in (
  'balanced','technical','physical','tactical','goalkeeping',
  'pace','strength','stamina','shooting','passing','dribbling','defending',
  'attacking','defensive'
 ) then
  raise exception 'Enfoque de entrenamiento no válido';
 end if;

 select user_id into v_save_owner from public.career_saves where id=p_save_id;
 if v_save_owner is distinct from auth.uid() then raise exception 'La partida no pertenece al usuario'; end if;

 select development into v_development
 from public.career_save_players
 where id=p_player_id and save_id=p_save_id
 for update;
 if not found then raise exception 'Jugador no encontrado en esta partida'; end if;

 v_development:=coalesce(v_development,'{}'::jsonb);
 if coalesce(v_development->'trainingWeeksApplied','[]'::jsonb) ? p_week_start::text then
  return false;
 end if;

 update public.career_save_players
 set fitness=p_fitness,
     development=jsonb_set(
       jsonb_set(
         jsonb_set(v_development,'{training_focus}',to_jsonb(p_focus),true),
         '{progress_points}',
         to_jsonb(greatest(0,coalesce((v_development->>'progress_points')::integer,0)+p_progress_gain)),
         true
       ),
       '{trainingWeeksApplied}',
       coalesce(v_development->'trainingWeeksApplied','[]'::jsonb) || to_jsonb(p_week_start::text),
       true
     )
 where id=p_player_id and save_id=p_save_id;

 return true;
end;
$function$;