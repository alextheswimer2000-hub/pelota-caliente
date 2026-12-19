-- Equipo aleatorio inicial Fantasy: 1 POR, 4 DEF, 4 MED, 2 DEL dentro del presupuesto.
create or replace function public.fantasy_random_team(p_team_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  t public.fantasy_teams%rowtype;
  picked jsonb := '[]'::jsonb;
  total numeric := 0;
  pos text; need int; r record; lineup jsonb := '{}'::jsonb; captain uuid;
begin
  select * into t from public.fantasy_teams where id=p_team_id and user_id=auth.uid() for update;
  if not found then raise exception 'No tienes permiso para gestionar este equipo'; end if;
  if exists(select 1 from public.team_players where team_id=t.id) then
    raise exception 'El equipo aleatorio solo está disponible con la plantilla vacía';
  end if;
  foreach pos in array array['POR','DEF','MED','DEL'] loop
    need := case pos when 'POR' then 1 when 'DEF' then 4 when 'MED' then 4 else 2 end;
    for r in
      select p.id, v.current_value as price from public.fantasy_player_market_values v
      join public.players p on p.id=v.player_id
      where v.competition_slug=t.competition_slug and p.position=pos and p.active and not coalesce(p.injured,false)
      order by random() limit need
    loop
      picked := picked || jsonb_build_object('player_id',r.id,'position',pos,'price',r.price);
      total := total + r.price;
    end loop;
  end loop;
  if jsonb_array_length(picked) < 11 then raise exception 'No hay jugadores suficientes en esta competición'; end if;
  if total > t.budget then raise exception 'El equipo aleatorio supera tu presupuesto, inténtalo otra vez'; end if;
  insert into public.team_players(team_id,player_id,purchase_price)
    select t.id,(x->>'player_id')::uuid,(x->>'price')::numeric from jsonb_array_elements(picked) x;
  insert into public.fantasy_transfer_history(team_id,player_id,action,amount)
    select t.id,(x->>'player_id')::uuid,'buy',(x->>'price')::numeric from jsonb_array_elements(picked) x;
  update public.fantasy_teams set budget=budget-total where id=t.id;
  -- Once 4-4-2 y capitán: el más caro entre MED/DEL
  select jsonb_object_agg(key,player_id) into lineup from (
    select (x->>'position')||'-'||(row_number() over (partition by x->>'position' order by (x->>'price')::numeric desc)-1) as key,
           x->>'player_id' as player_id
    from jsonb_array_elements(picked) x) s;
  select (x->>'player_id')::uuid into captain from jsonb_array_elements(picked) x
    where x->>'position' in ('MED','DEL') order by (x->>'price')::numeric desc limit 1;
  insert into public.fantasy_team_settings(team_id,formation,lineup_assignments,bench_assignments,captain_player_id,tactic_style,tactic_intensity,updated_at)
  values(t.id,'4-4-2',lineup,'{}'::jsonb,captain,'balanced','normal',now())
  on conflict(team_id) do update set formation='4-4-2',lineup_assignments=excluded.lineup_assignments,
    bench_assignments='{}'::jsonb,captain_player_id=excluded.captain_player_id,updated_at=now();
  return jsonb_build_object('success',true,'players',11,'total',total,'captain',captain);
end $function$;
revoke all on function public.fantasy_random_team(uuid) from public, anon;
grant execute on function public.fantasy_random_team(uuid) to authenticated;
