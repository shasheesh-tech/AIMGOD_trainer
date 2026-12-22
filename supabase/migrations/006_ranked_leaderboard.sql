-- =============================================================================
-- AimGODLabX — Migration 006: Ranked Leaderboard Eligibility & Global Standings
-- Safe additive migration preserving all legacy runs & historical scores.
-- Execute in Supabase SQL Editor.
-- =============================================================================

-- 1. Track ranked eligibility and visual color snapshots (ranked-safe)
alter table public.training_sessions
  add column if not exists is_ranked_eligible boolean not null default false,
  add column if not exists target_color text,
  add column if not exists crosshair_color text;

alter table public.user_settings
  alter column preferred_duration set default 60;

update public.user_settings
  set preferred_mode = 'gridshot'
  where preferred_mode = 'static_practice';

update public.user_settings
  set preferred_duration = 60
  where preferred_duration = 30;

-- 2. Trigger enforcing deterministic ranked eligibility on insert/update
-- Visual customizations (target_color, crosshair_color, arena_environment,
-- crosshair_style, target_shape, weapon_type) NEVER disqualify a session.
create or replace function public.sync_training_session_ranked_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_custom_count text;
  v_custom_speed text;
  v_speed_num numeric;
begin
  v_custom_count := new.config_snapshot->>'customTargetCount';
  v_custom_speed := new.config_snapshot->>'customSpeedMult';
  v_speed_num := 1;
  if v_custom_speed is not null and v_custom_speed ~ '^[0-9]+(\.[0-9]+)?$' then
    v_speed_num := v_custom_speed::numeric;
  end if;

  new.is_ranked_eligible := (
    coalesce(new.interrupted, false) = false
    and new.session_duration = 60
    and coalesce(new.difficulty_preset, 'standard') = 'standard'
    and new.target_diameter_mm = 120
    and v_custom_count is null
    and v_speed_num = 1
  );

  return new;
end;
$$;

drop trigger if exists trg_sync_ranked_eligibility on public.training_sessions;
create trigger trg_sync_ranked_eligibility
  before insert or update on public.training_sessions
  for each row execute function public.sync_training_session_ranked_eligibility();

-- Backfill existing historical rows against strict standard 60s ranked eligibility
update public.training_sessions
set is_ranked_eligible = (
  coalesce(interrupted, false) = false
  and session_duration = 60
  and coalesce(difficulty_preset, 'standard') = 'standard'
  and target_diameter_mm = 120
)
where is_ranked_eligible is distinct from (
  coalesce(interrupted, false) = false
  and session_duration = 60
  and coalesce(difficulty_preset, 'standard') = 'standard'
  and target_diameter_mm = 120
);

create index if not exists idx_training_sessions_ranked_lb
  on public.training_sessions (training_mode, total_score desc, completed_at asc)
  where is_ranked_eligible = true;

-- 3. Public Drill Leaderboard RPC (best eligible run per player, zero private PII)
create or replace function public.get_drill_leaderboard(
  p_mode text,
  p_limit integer default 50
)
returns table (
  rank_position bigint,
  total_players bigint,
  user_id uuid,
  player_name text,
  best_score integer,
  mode_rating numeric,
  mode_tier text,
  accuracy numeric,
  completed_at timestamptz,
  is_current_user boolean
)
language sql
security definer
set search_path = ''
as $$
  with per_player as (
    select distinct on (s.user_id)
      s.user_id,
      s.total_score as best_score,
      s.mode_rating,
      coalesce(s.mode_tier, 'Unranked') as mode_tier,
      s.accuracy,
      s.completed_at
    from public.training_sessions s
    where s.training_mode = p_mode
      and s.is_ranked_eligible = true
    order by s.user_id, s.total_score desc, s.mode_rating desc nulls last, s.completed_at asc
  ),
  ranked as (
    select
      row_number() over (
        order by pp.best_score desc, pp.mode_rating desc nulls last, pp.completed_at asc
      ) as rank_position,
      count(*) over () as total_players,
      pp.user_id,
      coalesce(nullif(p.display_name, ''), nullif(p.username, ''), 'Operative') as player_name,
      pp.best_score,
      pp.mode_rating,
      pp.mode_tier,
      pp.accuracy,
      pp.completed_at,
      (pp.user_id = auth.uid()) as is_current_user
    from per_player pp
    left join public.profiles p on p.id = pp.user_id
  )
  select
    r.rank_position,
    r.total_players,
    r.user_id,
    r.player_name,
    r.best_score,
    r.mode_rating,
    r.mode_tier,
    r.accuracy,
    r.completed_at,
    r.is_current_user
  from ranked r
  order by r.rank_position asc
  limit least(100, greatest(1, coalesce(p_limit, 50)));
$$;

grant execute on function public.get_drill_leaderboard(text, integer) to authenticated, anon;

-- 4. Current user's global position summary across every drill
create or replace function public.get_player_mode_positions()
returns table (
  training_mode text,
  rank_position bigint,
  total_players bigint,
  your_best_score integer,
  top_score integer
)
language sql
security definer
set search_path = ''
as $$
  with per_player as (
    select distinct on (s.training_mode, s.user_id)
      s.training_mode,
      s.user_id,
      s.total_score as best_score,
      s.mode_rating,
      s.completed_at
    from public.training_sessions s
    where s.is_ranked_eligible = true
    order by s.training_mode, s.user_id, s.total_score desc, s.mode_rating desc nulls last, s.completed_at asc
  ),
  ranked as (
    select
      pp.training_mode,
      pp.user_id,
      pp.best_score,
      row_number() over (
        partition by pp.training_mode
        order by pp.best_score desc, pp.mode_rating desc nulls last, pp.completed_at asc
      ) as rank_position,
      count(*) over (partition by pp.training_mode) as total_players,
      max(pp.best_score) over (partition by pp.training_mode) as top_score
    from per_player pp
  )
  select
    r.training_mode,
    r.rank_position,
    r.total_players,
    r.best_score as your_best_score,
    r.top_score
  from ranked r
  where r.user_id = auth.uid();
$$;

grant execute on function public.get_player_mode_positions() to authenticated;
