-- Sustituciones automáticas Fantasy desde el banquillo del snapshot.
--
-- Reglas:
-- * Solo en jornadas con status='finished': antes de eso, que un titular
--   aún no tenga puntos finales no significa que no haya jugado.
-- * Un titular con fila final en la jornada (aunque sea de 0 puntos)
--   jugó: no se sustituye.
-- * Un titular sin puntos finales se sustituye por un suplente del
--   snapshot que sí tenga puntos finales, prefiriendo misma posición y,
--   si no hay, el siguiente suplente disponible en orden de banquillo
--   (bench-0, bench-1, ...). Cada suplente entra como máximo una vez.
-- * El bonus de capitán (x1.5) es del jugador capitán: solo se aplica
--   si el capitán cuenta. El suplente que sustituye al capitán no
--   hereda el bonus. Los ajustes tácticos se calculan con la posición
--   del jugador que finalmente cuenta.
-- * Se mantiene el resto del cálculo anterior (puntos finales del
--   snapshot, redondeo por jugador, jugador debe seguir en plantilla).
create or replace function public.recalculate_fantasy_points(p_competition_slug text default null, p_team_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.fantasy_rounds
            where starts_at <= now() and starts_at > now() - interval '120 seconds'
              and (p_competition_slug is null or competition_slug = p_competition_slug)
  loop perform public.lock_fantasy_round(r.id); end loop;
  update public.fantasy_teams t
  set total_points = coalesce((
    with snap as (
      select s.round_id, s.lineup_assignments, s.bench_assignments,
             s.captain_player_id, s.tactic_style, s.tactic_intensity,
             fr.round_label, fr.status as round_status
        from public.fantasy_round_snapshots s
        join public.fantasy_rounds fr
          on fr.id = s.round_id and fr.competition_slug = t.competition_slug
       where s.team_id = t.id
    ),
    starters_raw as (
      select s.*, slot.k as slot_key, slot.v as player_id_text, p.position,
             exists (select 1 from public.player_match_points pmp
                      where pmp.player_id::text = slot.v
                        and pmp.competition_slug = t.competition_slug
                        and pmp.round_label = s.round_label
                        and pmp.is_final = true) as has_final
        from snap s
        cross join lateral jsonb_each_text(coalesce(s.lineup_assignments, '{}'::jsonb)) as slot(k, v)
        left join public.players p on p.id::text = slot.v
    ),
    starters as (
      select distinct on (round_id, player_id_text) *
        from starters_raw order by round_id, player_id_text, slot_key
    ),
    bench_raw as (
      select s.*, slot.k as bench_key, slot.v as player_id_text, p.position,
             case when slot.k ~ '^bench-[0-9]+$'
                  then substring(slot.k from 7)::integer else 1000 end as bench_order,
             exists (select 1 from public.player_match_points pmp
                      where pmp.player_id::text = slot.v
                        and pmp.competition_slug = t.competition_slug
                        and pmp.round_label = s.round_label
                        and pmp.is_final = true) as has_final
        from snap s
        cross join lateral jsonb_each_text(coalesce(s.bench_assignments, '{}'::jsonb)) as slot(k, v)
        left join public.players p on p.id::text = slot.v
    ),
    bench as (
      select distinct on (round_id, player_id_text) *
        from bench_raw order by round_id, player_id_text, bench_order, bench_key
    ),
    missing as (
      select st.*,
             row_number() over (partition by st.round_id, st.position
                                order by st.slot_key) as rn_pos
        from starters st
       where not st.has_final and st.round_status = 'finished'
    ),
    eligible_bench as (
      select b.*,
             row_number() over (partition by b.round_id, b.position
                                order by b.bench_order, b.bench_key) as rn_pos
        from bench b
       where b.has_final
         and not exists (select 1 from starters st
                          where st.round_id = b.round_id
                            and st.player_id_text = b.player_id_text)
    ),
    same_pos_pairs as (
      select m.round_id, m.player_id_text as missing_id, b.player_id_text as sub_id
        from missing m
        join eligible_bench b
          on b.round_id = m.round_id
         and b.position is not distinct from m.position
         and b.rn_pos = m.rn_pos
    ),
    remaining_missing as (
      select m.*,
             row_number() over (partition by m.round_id order by m.slot_key) as rn
        from missing m
       where not exists (select 1 from same_pos_pairs sp
                          where sp.round_id = m.round_id
                            and sp.missing_id = m.player_id_text)
    ),
    remaining_bench as (
      select b.*,
             row_number() over (partition by b.round_id
                                order by b.bench_order, b.bench_key) as rn
        from eligible_bench b
       where not exists (select 1 from same_pos_pairs sp
                          where sp.round_id = b.round_id
                            and sp.sub_id = b.player_id_text)
    ),
    fallback_pairs as (
      select rm.round_id, rm.player_id_text as missing_id, rb.player_id_text as sub_id
        from remaining_missing rm
        join remaining_bench rb
          on rb.round_id = rm.round_id and rb.rn = rm.rn
    ),
    subs as (
      select * from same_pos_pairs
      union all
      select * from fallback_pairs
    ),
    effective as (
      select round_id, round_label, captain_player_id, tactic_style,
             tactic_intensity, player_id_text
        from starters where has_final
      union all
      select b.round_id, b.round_label, b.captain_player_id, b.tactic_style,
             b.tactic_intensity, b.player_id_text
        from bench b
        join subs on subs.round_id = b.round_id and subs.sub_id = b.player_id_text
    )
    select sum(round(pmp.points
      * case when e.captain_player_id::text = e.player_id_text then 1.5 else 1.0 end
      * case when e.tactic_style = 'possession' and p.position = 'MED' then 1.05
             when e.tactic_style = 'counter' and p.position = 'DEL' then 1.05
             when e.tactic_style = 'pressing' and p.position in ('MED','DEL') then 1.03
             when e.tactic_style = 'lowblock' and p.position in ('POR','DEF') then 1.05
             else 1.0 end
      * case e.tactic_intensity when 'high' then 1.02 when 'calm' then 0.98 else 1.0 end
    , 2))
    from effective e
    join public.team_players tp
      on tp.team_id = t.id and tp.player_id::text = e.player_id_text
    join public.players p on p.id = tp.player_id
    join public.player_match_points pmp
      on pmp.player_id = tp.player_id
     and pmp.competition_slug = t.competition_slug
     and pmp.round_label = e.round_label
     and pmp.is_final = true
  ), 0)
  where (p_competition_slug is null or t.competition_slug = p_competition_slug)
    and (p_team_id is null or t.id = p_team_id);
end; $$;

-- Basket duelos: techo/ritmo ya existente, documentado (sin cambio funcional).
-- basketball_duel_submit_result ya exige: sesión y participante, score<=shots,
-- best_streak<=score, envío solo tras duration_seconds-3 desde start_at, y
-- shots <= floor(min(duration, elapsed)/1.30)+1 (el tiempo transcurrido se
-- recorta a la duración, así que enviar tarde no sube el techo).
-- Lo que NO hace, a diferencia del modo solo (basketball_finish_run deriva el
-- resultado de basketball_shots), es derivar el resultado de tiros registrados:
-- el cliente de duelo juega con runId=null y no registra tiros, y
-- basketball_runs no tiene vínculo con el duelo. Exigirlo ahora rompería los
-- duelos de clientes en caché (PWA) que envían sin tiros registrados.
-- Paso siguiente seguro: tabla/RPC de tiros de duelo + cliente que registre
-- cada tiro durante el duelo, desplegado antes de hacerlo obligatorio.
comment on function public.basketball_duel_submit_result(uuid, integer, integer, integer) is
  'Resultado de duelo con techo fisico: shots <= floor(min(duration,elapsed)/1.30)+1, score<=shots, streak<=score, envio tras duration-3s. No deriva de tiros registrados (el cliente de duelo no los registra todavia); ver migracion 20261219130000.';
