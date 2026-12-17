
alter table public.basketball_scores
  add column if not exists difficulty text not null default 'easy'
  check (difficulty in ('easy','medium','hard'));

create table if not exists public.basketball_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coins integer not null default 0 check (coins >= 0),
  unlocked_difficulty text not null default 'easy' check (unlocked_difficulty in ('easy','medium','hard')),
  owned_balls text[] not null default array['classic']::text[],
  selected_ball text not null default 'classic',
  updated_at timestamptz not null default now(),
  constraint basketball_selected_ball_owned check (selected_ball = any(owned_balls))
);
alter table public.basketball_profiles enable row level security;
drop policy if exists "Users read own basketball profile" on public.basketball_profiles;
create policy "Users read own basketball profile" on public.basketball_profiles
 for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.basketball_profiles to authenticated;

create table if not exists public.basketball_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode_seconds smallint not null check (mode_seconds in (30,60,90)),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  score integer,
  shots integer,
  coins_awarded integer,
  stage_cleared boolean
);
alter table public.basketball_runs enable row level security;
create index if not exists basketball_runs_user_started_idx on public.basketball_runs(user_id,started_at desc);
create index if not exists basketball_scores_user_leaderboard_idx on public.basketball_scores(user_id,mode_seconds,difficulty,score desc,created_at asc);


drop policy if exists "Users can submit their own basketball scores" on public.basketball_scores;

drop view if exists public.basketball_leaderboard;
create view public.basketball_leaderboard
with (security_invoker = true)
as
select distinct on (user_id, mode_seconds, difficulty)
  user_id, player_name, mode_seconds, difficulty, score, shots, made, created_at
from public.basketball_scores
order by user_id, mode_seconds, difficulty, score desc, created_at asc;
grant select on public.basketball_leaderboard to anon, authenticated;

create or replace function public.basketball_start_run(p_mode_seconds smallint, p_difficulty text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_unlocked text;
  v_run uuid;
  v_rank integer;
begin
  if v_user is null then raise exception 'Inicia sesión para jugar y guardar tu progreso.'; end if;
  if p_mode_seconds not in (30,60,90) then raise exception 'Duración no válida.'; end if;
  if p_difficulty not in ('easy','medium','hard') then raise exception 'Dificultad no válida.'; end if;
  insert into public.basketball_profiles(user_id) values (v_user) on conflict (user_id) do nothing;
  select unlocked_difficulty into v_unlocked from public.basketball_profiles where user_id=v_user for update;
  v_rank := case p_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end;
  if v_rank > (case v_unlocked when 'easy' then 1 when 'medium' then 2 else 3 end) then
    raise exception 'Supera el nivel anterior para desbloquear esta dificultad.';
  end if;
  insert into public.basketball_runs(user_id,mode_seconds,difficulty)
  values(v_user,p_mode_seconds,p_difficulty) returning id into v_run;
  return v_run;
end;
$$;

create or replace function public.basketball_finish_run(
  p_run_id uuid, p_player_name text, p_made integer, p_shots integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_run public.basketball_runs%rowtype;
  v_target integer;
  v_bonus integer;
  v_award integer;
  v_clear boolean;
  v_next text;
  v_coins integer;
begin
  if v_user is null then raise exception 'Sesión no válida.'; end if;
  select * into v_run from public.basketball_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Partida no encontrada.'; end if;
  if v_run.completed_at is not null then raise exception 'Esta partida ya se ha contabilizado.'; end if;
  if clock_timestamp() < v_run.started_at + make_interval(secs => v_run.mode_seconds - 4) then
    raise exception 'La partida todavía no ha terminado.';
  end if;
  if p_made < 0 or p_shots < p_made or p_shots > v_run.mode_seconds * 2 + 5 then
    raise exception 'Resultado no válido.';
  end if;
  v_target := (case v_run.difficulty when 'easy' then 5 when 'medium' then 8 else 11 end) * (v_run.mode_seconds / 30);
  v_clear := p_made >= v_target;
  v_bonus := case when not v_clear then 0 when v_run.difficulty='easy' then 12 when v_run.difficulty='medium' then 24 else 40 end;
  v_award := p_made * 2 + v_bonus;
  v_next := case
    when v_clear and v_run.difficulty='easy' then 'medium'
    when v_clear and v_run.difficulty='medium' then 'hard'
    else v_run.difficulty end;
  update public.basketball_profiles
    set coins=coins+v_award,
        unlocked_difficulty=case
          when (case v_next when 'easy' then 1 when 'medium' then 2 else 3 end) >
               (case unlocked_difficulty when 'easy' then 1 when 'medium' then 2 else 3 end)
          then v_next else unlocked_difficulty end,
        updated_at=now()
    where user_id=v_user returning coins into v_coins;
  insert into public.basketball_scores(user_id,player_name,mode_seconds,difficulty,score,shots,made)
  values(v_user,left(coalesce(nullif(trim(p_player_name),''),'Jugador'),24),v_run.mode_seconds,v_run.difficulty,p_made,p_shots,p_made);
  update public.basketball_runs set completed_at=now(),score=p_made,shots=p_shots,
    coins_awarded=v_award,stage_cleared=v_clear where id=p_run_id;
  return jsonb_build_object('score',p_made,'target',v_target,'cleared',v_clear,
    'coins_awarded',v_award,'coins_total',v_coins,'unlocked_difficulty',v_next);
end;
$$;

create or replace function public.basketball_buy_ball(p_ball_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_user uuid := auth.uid();
 v_cost integer;
 v_coins integer;
begin
 if v_user is null then raise exception 'Inicia sesión.'; end if;
 v_cost := case p_ball_id when 'flame' then 35 when 'neon' then 60 when 'galaxy' then 100 when 'gold' then 150 else null end;
 if v_cost is null then raise exception 'Balón no válido.'; end if;
 insert into public.basketball_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 update public.basketball_profiles set coins=coins-v_cost,
   owned_balls=array_append(owned_balls,p_ball_id),updated_at=now()
 where user_id=v_user and coins>=v_cost and not (p_ball_id=any(owned_balls))
 returning coins into v_coins;
 if not found then raise exception 'No tienes monedas suficientes o ya tienes este balón.'; end if;
 return jsonb_build_object('coins_total',v_coins,'ball_id',p_ball_id);
end;
$$;

create or replace function public.basketball_select_ball(p_ball_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid := auth.uid();
begin
 if v_user is null then raise exception 'Inicia sesión.'; end if;
 update public.basketball_profiles set selected_ball=p_ball_id,updated_at=now()
 where user_id=v_user and p_ball_id=any(owned_balls);
 if not found then raise exception 'Ese balón todavía está bloqueado.'; end if;
 return jsonb_build_object('selected_ball',p_ball_id);
end;
$$;

revoke all on function public.basketball_start_run(smallint,text) from public, anon;
revoke all on function public.basketball_finish_run(uuid,text,integer,integer) from public, anon;
revoke all on function public.basketball_buy_ball(text) from public, anon;
revoke all on function public.basketball_select_ball(text) from public, anon;
grant execute on function public.basketball_start_run(smallint,text) to authenticated;
grant execute on function public.basketball_finish_run(uuid,text,integer,integer) to authenticated;
grant execute on function public.basketball_buy_ball(text) to authenticated;
grant execute on function public.basketball_select_ball(text) to authenticated;
