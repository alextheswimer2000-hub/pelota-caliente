create or replace function public.basketball_buy_ball(p_ball_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := auth.uid();
  v_cost integer;
  v_coins integer;
begin
  if v_user is null then raise exception 'Inicia sesión.'; end if;
  v_cost := case p_ball_id
    when 'flame' then 35
    when 'neon' then 60
    when 'galaxy' then 100
    when 'gold' then 150
    when 'lava' then 190
    when 'aqua' then 210
    when 'toxic' then 230
    when 'sunset' then 250
    when 'royal' then 280
    when 'phantom' then 320
    else null
  end;
  if v_cost is null then raise exception 'Balón no válido.'; end if;
  insert into public.basketball_profiles(user_id)
  values(v_user) on conflict(user_id) do nothing;
  update public.basketball_profiles
  set coins=coins-v_cost,
      owned_balls=array_append(owned_balls,p_ball_id),
      updated_at=now()
  where user_id=v_user
    and coins>=v_cost
    and not (p_ball_id=any(owned_balls))
  returning coins into v_coins;
  if not found then
    raise exception 'No tienes monedas suficientes o ya tienes este balón.';
  end if;
  return jsonb_build_object('coins_total',v_coins,'ball_id',p_ball_id);
end;
$function$;
