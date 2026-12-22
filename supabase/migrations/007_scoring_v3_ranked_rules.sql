-- =============================================================================
-- AimGODLabX — Migration 007: Scoring v3 Ranked Rules & Reaction 150mm Default
-- Additive migration: keeps legacy v1/v2 runs intact in training_sessions /
-- history while isolating Scoring v3 leaderboards (centered 3x3 Gridshot/Sixshot,
-- slowed Tracking calibration, and 150mm Reaction active-rate rules).
-- Execute in Supabase SQL Editor.
-- =============================================================================

-- 1. Update ranked-eligibility trigger:
--    - Reaction Training drills require 150mm default diameter
--    - All other drills require 120mm default diameter
--    - Visual customizations (target_color, crosshair_color, crosshair_style,
--      target_shape, arena_environment, weapon_type) remain 100% Ranked-eligible.
create or replace function public.sync_training_session_ranked_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_custom_count text;
  v_custom_speed text;
  v_speed_num numeric;
  v_required_mm integer;
begin
  v_custom_count := new.config_snapshot->>'customTargetCount';
  v_custom_speed := new.config_snapshot->>'customSpeedMult';
  v_speed_num := 1;
  if v_custom_speed is not null and v_custom_speed ~ '^[0-9]+(\.[0-9]+)?$' then
    v_speed_num := v_custom_speed::numeric;
  end if;

  if new.training_mode in (
    'reactionshot',
    'reflexshot',
    'popup_reaction',
    'decision_shot',
    'peripheral_detection',
    'flash_target'
  ) then
    v_required_mm := 150;
  else
    v_required_mm := 120;
  end if;

  new.is_ranked_eligible := (
    coalesce(new.interrupted, false) = false
    and new.session_duration = 60
    and coalesce(new.difficulty_preset, 'standard') = 'standard'
    and new.target_diameter_mm = v_required_mm
    and v_custom_count is null
    and v_speed_num = 1
  );

  return new;
end;
$$;

-- 2. Leaderboard RPC scoped to active Scoring v3 rules so v1/v2 runs never mix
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
      and coalesce(s.scoring_version, 1) = 3
    order by s.user_id, s.total_score desc, s.mode_rating desc nulls last, s.completed_at asc
  ),
  ranked as (
    select
      row_number() over (
        order by pp.best_score desc, pp.mode_rating desc nulls last, pp.completed_at asc
      ) as rank_position,
      count(*) over () as total_players,
      pp.user_id,
      coalesce(
        nullif(pg_catalog.btrim(p.display_name), ''),
        nullif(pg_catalog.btrim(p.username), ''),
        'Operative'
      ) as player_name,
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

-- 3. Player position summary scoped to active Scoring v3 rules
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
      and coalesce(s.scoring_version, 1) = 3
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
