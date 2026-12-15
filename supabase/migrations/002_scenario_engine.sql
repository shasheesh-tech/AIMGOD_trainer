-- =============================================================================
-- AimGODLabX Stage 2b — Scenario Engine Migration (37 Modes + Difficulty/Seed)
-- Safe additive migration preserving all existing 001_initial_schema records.
-- Execute in Supabase SQL Editor after 001_initial_schema.sql.
-- =============================================================================

-- 1. Expand mode -> category resolver with all 37 modes across 5 categories
create or replace function public.resolve_training_category(p_mode text)
returns text
language sql
immutable
as $$
  select case p_mode
    when 'static_practice' then 'flick'
    when 'gridshot' then 'flick'
    when 'sixshot' then 'flick'
    when 'spidershot' then 'flick'
    when 'microshot' then 'flick'
    when 'snap_tiles' then 'flick'
    when 'reading_wall' then 'flick'
    when 'wall_cluster' then 'flick'
    when 'headshot_line' then 'flick'
    when 'long_range_micro' then 'flick'
    when 'wide_flick' then 'flick'
    when 'strafeshot' then 'tracking'
    when 'motionshot' then 'tracking'
    when 'reactive_tracking' then 'tracking'
    when 'strafe_track' then 'tracking'
    when 'circle_track' then 'tracking'
    when 'smooth_precision_track' then 'tracking'
    when 'air_track' then 'tracking'
    when 'healthbar_track' then 'tracking'
    when 'sequential_switching' then 'switching'
    when 'multi_target_switching' then 'switching'
    when 'priority_switching' then 'switching'
    when 'speed_switch' then 'switching'
    when 'evasive_switch' then 'switching'
    when 'track_then_switch' then 'switching'
    when 'reactionshot' then 'reaction'
    when 'reflexshot' then 'reaction'
    when 'popup_reaction' then 'reaction'
    when 'decision_shot' then 'reaction'
    when 'peripheral_detection' then 'reaction'
    when 'flash_target' then 'reaction'
    when 'survivalshot' then 'survival'
    when 'falling_targets' then 'survival'
    when 'incoming_targets' then 'survival'
    when 'shrinking_time' then 'survival'
    when 'streak_mode' then 'survival'
    when 'bot_peek' then 'survival'
    else null
  end;
$$;

-- 2. Add difficulty preset, benchmark flag & reproducible PRNG seed columns
alter table public.training_sessions
  add column if not exists difficulty_preset text not null default 'standard'
    check (difficulty_preset in ('easy', 'standard', 'hard')),
  add column if not exists is_benchmark boolean not null default false,
  add column if not exists seed bigint;

create index if not exists idx_training_sessions_benchmark
  on public.training_sessions (user_id, is_benchmark, training_mode, total_score desc)
  where is_benchmark = true;

-- 3. Update atomic session submission RPC cleanly (backward-compatible default args)
drop function if exists public.submit_training_session(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb
);

create or replace function public.submit_training_session(
  p_client_submission_id uuid,
  p_training_mode text,
  p_weapon_type text,
  p_arena_environment text,
  p_target_shape text,
  p_target_size text,
  p_target_diameter_mm integer,
  p_crosshair_style text,
  p_session_duration integer,
  p_total_score integer,
  p_accuracy numeric,
  p_targets_hit integer,
  p_targets_missed integer,
  p_total_shots integer,
  p_completed_at timestamptz default null,
  p_average_reaction_time_ms integer default null,
  p_fastest_reaction_ms integer default null,
  p_average_hit_interval_ms integer default null,
  p_tracking_accuracy numeric default null,
  p_tracking_time_sec numeric default null,
  p_wrong_selections integer default null,
  p_missed_opportunities integer default null,
  p_targets_eliminated integer default null,
  p_targets_escaped integer default null,
  p_peak_difficulty numeric default null,
  p_extra_metrics jsonb default '{}'::jsonb,
  p_difficulty_preset text default 'standard',
  p_is_benchmark boolean default false,
  p_seed bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_category text;
  v_existing_id uuid;
  v_session_id uuid;
  v_completed_at timestamptz;
  v_expected_accuracy numeric;
  v_acq_speed numeric(6,2);
  v_is_tracking boolean;
  v_preset text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required to store training sessions.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'Operative profile not provisioned for current account.' using errcode = '23503';
  end if;

  if p_client_submission_id is not null then
    select s.id into v_existing_id
    from public.training_sessions s
    where s.user_id = v_user_id
      and s.client_submission_id = p_client_submission_id;

    if v_existing_id is not null then
      return pg_catalog.jsonb_build_object(
        'session_id', v_existing_id,
        'duplicate', true
      );
    end if;
  end if;

  v_category := public.resolve_training_category(p_training_mode);
  if v_category is null then
    raise exception 'Invalid training_mode: %', coalesce(p_training_mode, '<null>') using errcode = '22023';
  end if;

  v_is_tracking := (p_training_mode in (
    'strafeshot', 'motionshot', 'reactive_tracking', 'strafe_track',
    'circle_track', 'smooth_precision_track', 'air_track', 'healthbar_track',
    'track_then_switch'
  ));

  v_preset := coalesce(nullif(p_difficulty_preset, ''), 'standard');
  if v_preset not in ('easy', 'standard', 'hard') then
    raise exception 'Invalid difficulty_preset: %', v_preset using errcode = '22023';
  end if;

  if p_session_duration not in (15, 30, 60, 90, 120, 150, 180) then
    raise exception 'Invalid session_duration: %', p_session_duration using errcode = '22023';
  end if;

  if p_targets_hit < 0 or p_targets_missed < 0 or p_total_shots <> (p_targets_hit + p_targets_missed) then
    raise exception 'Shot count mismatch: total_shots must equal targets_hit + targets_missed.' using errcode = '22023';
  end if;

  if p_total_shots > (p_session_duration * 25) then
    raise exception 'Implausible shot rate for session duration.' using errcode = '22023';
  end if;

  if p_total_score < 0 or p_total_score > (p_session_duration * 15000) then
    raise exception 'Implausible score for session duration.' using errcode = '22023';
  end if;

  if p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'Accuracy out of range [0, 100].' using errcode = '22023';
  end if;

  if not v_is_tracking and p_total_shots > 0 then
    v_expected_accuracy := pg_catalog.round((p_targets_hit::numeric / p_total_shots::numeric) * 100, 1);
    if pg_catalog.abs(p_accuracy - v_expected_accuracy) > 0.5 then
      raise exception 'Accuracy (%) inconsistent with hits/shots (% / %).', p_accuracy, p_targets_hit, p_total_shots using errcode = '22023';
    end if;
  end if;

  if v_is_tracking and p_tracking_time_sec is not null and p_tracking_time_sec > (p_session_duration + 1.0) then
    raise exception 'tracking_time_sec cannot exceed session_duration.' using errcode = '22023';
  end if;

  if p_extra_metrics is null or pg_catalog.jsonb_typeof(p_extra_metrics) <> 'object' then
    raise exception 'extra_metrics must be a JSON object.' using errcode = '22023';
  end if;

  v_completed_at := coalesce(p_completed_at, pg_catalog.now());
  if v_completed_at > (pg_catalog.now() + interval '5 minutes') then
    v_completed_at := pg_catalog.now();
  end if;

  v_acq_speed := pg_catalog.round(p_targets_hit::numeric / p_session_duration::numeric, 2);

  begin
    insert into public.training_sessions (
      user_id,
      client_submission_id,
      training_mode,
      training_category,
      difficulty_preset,
      is_benchmark,
      seed,
      weapon_type,
      arena_environment,
      target_shape,
      target_size,
      target_diameter_mm,
      crosshair_style,
      session_duration,
      total_score,
      accuracy,
      targets_hit,
      targets_missed,
      total_shots,
      completed_at
    )
    values (
      v_user_id,
      p_client_submission_id,
      p_training_mode,
      v_category,
      v_preset,
      coalesce(p_is_benchmark, false),
      p_seed,
      p_weapon_type,
      p_arena_environment,
      p_target_shape,
      p_target_size,
      p_target_diameter_mm,
      p_crosshair_style,
      p_session_duration,
      p_total_score,
      p_accuracy,
      p_targets_hit,
      p_targets_missed,
      p_total_shots,
      v_completed_at
    )
    returning id into v_session_id;
  exception when unique_violation then
    if p_client_submission_id is not null then
      select s.id into v_existing_id
      from public.training_sessions s
      where s.user_id = v_user_id
        and s.client_submission_id = p_client_submission_id;
      if v_existing_id is not null then
        return pg_catalog.jsonb_build_object(
          'session_id', v_existing_id,
          'duplicate', true
        );
      end if;
    end if;
    raise;
  end;

  insert into public.session_metrics (
    session_id,
    user_id,
    average_reaction_time_ms,
    fastest_reaction_ms,
    average_hit_interval_ms,
    target_acquisition_speed,
    tracking_accuracy,
    tracking_time_sec,
    wrong_selections,
    missed_opportunities,
    targets_eliminated,
    targets_escaped,
    peak_difficulty,
    extra_metrics
  )
  values (
    v_session_id,
    v_user_id,
    p_average_reaction_time_ms,
    p_fastest_reaction_ms,
    p_average_hit_interval_ms,
    v_acq_speed,
    p_tracking_accuracy,
    p_tracking_time_sec,
    p_wrong_selections,
    p_missed_opportunities,
    p_targets_eliminated,
    p_targets_escaped,
    p_peak_difficulty,
    p_extra_metrics
  );

  return pg_catalog.jsonb_build_object(
    'session_id', v_session_id,
    'duplicate', false
  );
end;
$$;

revoke all on function public.submit_training_session(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb, text, boolean, bigint
) from public, anon;

grant execute on function public.submit_training_session(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb, text, boolean, bigint
) to authenticated;
