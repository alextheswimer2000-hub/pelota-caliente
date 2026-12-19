-- Ranking público de puntos de comunidad (juegos.html).
-- Hasta ahora el monedero era invisible para los demás: había puntos,
-- niveles, racha y ruleta, pero ninguna clasificación de comunidad que
-- diera ganas de sumar. Una sola RPC de lectura, mismo patrón que
-- porra_ranking: SECURITY DEFINER, search_path vacío y nombre público
-- siempre el username (un correo jamás se muestra).
-- Solo salen username, avatar y puntos totales; nada de correos,
-- actividad ni fechas de conexión. Es idempotente.

create or replace function public.community_points_leaderboard()
returns jsonb
language sql security definer set search_path to ''
as $$
  select coalesce(jsonb_agg(row order by (row->>'points')::integer desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'username', case when pr.username is null or pr.username like '%@%'
                       then 'Jugador' else pr.username end,
      'avatar', case when pr.avatar_choice in
                       ('⚽','🏀','🦁','🐺','🦅','🐉','👑','🔥')
                     then pr.avatar_choice else '⚽' end,
      'points', w.points) as row
    from public.user_point_wallets w
    left join public.profiles pr on pr.id = w.user_id
    where w.points > 0
    order by w.points desc, w.updated_at asc
    limit 20
  ) t;
$$;

revoke all on function public.community_points_leaderboard() from public;
grant execute on function public.community_points_leaderboard() to anon, authenticated;

-- Rollback: drop function public.community_points_leaderboard();
-- El cliente (juegos.html) ya tolera que la RPC no exista todavía y
-- enseña un aviso con reintento en vez de romperse.
